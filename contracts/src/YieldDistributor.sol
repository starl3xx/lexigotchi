// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IFeeRouter} from "./interfaces/IFeeRouter.sol";
import {MerkleEpochs} from "./MerkleEpochs.sol";

/**
 * @title YieldDistributor
 * @notice Streams the UPPERCASE-only daily yield (v0.2 §1.5) from the FeeRouter pool. Each epoch the
 *         keeper computes every eligible word's share — full-UPPERCASE, staked, not-hungry, weighted
 *         by tier (Common 1 … Mythic 4, decisions.md #67) × prestige (1.10^level), with peckish
 *         words at half — and
 *         posts the root. The epoch's total is pulled from the pool at open time, so the pool only
 *         ever pays a fraction of itself: `pool × dailyDistributionRate`, self-scaling and never
 *         draining (the equilibrium the sim finds). This is the FeeRouter's `poolPayer`.
 */
contract YieldDistributor is MerkleEpochs {
    constructor(IERC20 _word, IFeeRouter _feeRouter, address _keeper, address initialOwner)
        MerkleEpochs(_word, _feeRouter, _keeper, initialOwner)
    {}

    function _pull(uint256 amount) internal override returns (uint256 got) {
        return feeRouter.payFromPool(address(this), amount);
    }

    /// @notice The most one day's earnings may pull from the Rewards Pool: 1%, the game's own rate
    ///         (`params.ts` `staking.dailyDistributionRate`; tests/owner-key-limits.test.ts holds the two
    ///         together). A constant, so no key can raise it: a rogue or leaked keeper key could
    ///         misdirect at most 1% of the pool a day, never the pool at once (decisions.md #95).
    uint16 public constant DAILY_CAP_BPS = 100;

    error NotToday();
    error OverDailyCap();

    /// @dev One epoch per UTC day, and only TODAY's: `epochId` is the UTC day (the keeper's own
    ///      numbering, `jobs.ts` `openStream`), so a day can't be opened early, late, or twice. The pool
    ///      only grows between the keeper's read and its send (nothing else pays out of it), so the
    ///      keeper's 1% of what it read always fits under 1% of what is there.
    function _checkOpen(uint256 epochId, uint256 amount) internal view override {
        if (epochId != block.timestamp / 1 days) revert NotToday();
        if (amount > (feeRouter.poolBalance() * DAILY_CAP_BPS) / 10_000) revert OverDailyCap();
    }
}
