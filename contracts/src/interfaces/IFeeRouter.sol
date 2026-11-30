// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/**
 * @dev Fee sources, one configurable split each. Mirrors `params.ts splits.*`.
 *      PRESTIGE and FORGE are their own slots (the deploy script defaults both to the paid-action
 *      75/10/10/5 split). ROYALTY is the in-game Market sale fee (SaleFees -> Rewards Pool, tunable
 *      independently post-mintout). SHOP is the Shop's USDC->WORD buyback (kept separate from
 *      ROYALTY so Shop stays permanently 0% jackpot even if Market fees later share with the jackpot).
 */
library FeeSource {
    uint8 internal constant PACK_MINT = 0;
    uint8 internal constant DAILY_MINT = 1;
    uint8 internal constant ROLL = 2;
    uint8 internal constant CLAIM = 3;
    uint8 internal constant SNACK = 4;
    uint8 internal constant PRESTIGE = 5;
    uint8 internal constant ROYALTY = 6;
    uint8 internal constant SHOP = 7;
    uint8 internal constant FORGE = 8;
    uint8 internal constant COUNT = 9;
}

/**
 * @title IFeeRouter
 * @notice The on-chain analog of the sim's four-bucket ledger (`src/lib/sim/ledger.ts`):
 *         every fee is split into pool / jackpot / burn / treasury, and the pool/jackpot/
 *         bounty buckets can never pay out more $WORD than they hold (solvency by construction).
 */
interface IFeeRouter {
    /// @notice Credit `amount` of already-delivered $WORD into the buckets for `source`.
    /// @dev Caller must be an authorized collector and must have transferred `amount` in first.
    function route(uint8 source, uint256 amount) external;

    function payFromPool(address to, uint256 amount) external returns (uint256 paid);
    function payFromJackpot(address to, uint256 amount) external returns (uint256 paid);
    function payFromBounty(address to, uint256 amount) external returns (uint256 paid);

    function poolBalance() external view returns (uint256);
    function jackpotBalance() external view returns (uint256);
    function bountyBalance() external view returns (uint256);
}
