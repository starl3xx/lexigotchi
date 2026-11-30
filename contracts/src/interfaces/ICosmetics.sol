// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/**
 * @title ICosmetics
 * @notice Minimal mint surface the Shop calls on every purchase (`itemId` = ERC-1155 token id).
 */
interface ICosmetics {
    function mint(address to, uint256 id, uint256 amount) external;
}
