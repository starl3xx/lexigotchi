// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IFeeRouter} from "./interfaces/IFeeRouter.sol";
import {MerkleEpochs} from "./MerkleEpochs.sol";

/**
 * @title Bounty
 * @notice The renewable theme bounty (decisions.md "Renewable late-game loop"). Each period features
 *         a category of words; every owner of a staked + not-hungry matching word shares the bounty
 *         bucket pro-rata (weighted `TIER_WEIGHT^rarityWeight × prestige`, the tiers' earning
 *         weights, applied by the keeper off chain; not Words' claim multipliers). The bucket is funded
 *         zero-sum by the FeeRouter's pool carve (`bountyCarveBps`), so it never touches jackpot/yield
 *         solvency. The keeper computes each period's matching set + shares off-chain (the theme
 *         predicate + tier live in the published economy) and posts the root; an unsatisfied period
 *         simply isn't opened, so its funds roll forward in the bucket. This is the `bountyPayer`.
 *
 *         `epochId` is the period index; `meta` carries the themeId for that period.
 */
contract Bounty is MerkleEpochs {
    constructor(IERC20 _word, IFeeRouter _feeRouter, address _keeper, address initialOwner)
        MerkleEpochs(_word, _feeRouter, _keeper, initialOwner)
    {}

    function _pull(uint256 amount) internal override returns (uint256 got) {
        return feeRouter.payFromBounty(address(this), amount);
    }

    /// @notice A bounty week, in days. Weeks count from Unix day 0, a Thursday, so a week runs Thursday
    ///         to Wednesday (UTC), as the game's do (`params.ts` `bounty.periodDays`, held together by
    ///         tests/owner-key-limits.test.ts).
    uint256 public constant PERIOD_DAYS = 7;

    error NotLastWeek();

    /// @dev Only the week that just ended may open, once (decisions.md #95): `epochId` is the week's
    ///      index (the keeper's `bountyPeriodToSettle`), so the bucket can't be emptied by opening old
    ///      or future weeks. The bucket pays out whole each week by design, so its size needs no cap.
    function _checkOpen(uint256 epochId, uint256) internal view override {
        uint256 week = block.timestamp / 1 days / PERIOD_DAYS;
        if (week == 0 || epochId != week - 1) revert NotLastWeek();
    }
}
