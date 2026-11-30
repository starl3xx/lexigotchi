// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {FeeRouter} from "../src/FeeRouter.sol";
import {ItemFees} from "../src/ItemFees.sol";
import {IPackPricePeg} from "../src/Shop.sol";
import {IFeeRouter} from "../src/interfaces/IFeeRouter.sol";

/**
 * @title DeployItemFees
 * @notice Adds ItemFees (decisions.md #90) beside a suite that's already deployed, as SaleFees and the
 *         Shop were added: deploy it, and register it as a FeeRouter collector. It sets no fee: an item's
 *         fee is set once the item is listed and has an id (`setFee`, owner).
 *
 *         Required env: FEE_ROUTER, LETTERS (the peg: Letters' `packPrice`). Optional: PEG_PACK_USDC (the
 *         pack's dollar price, default 1e6 = $1), ITEM_FEES_OWNER (default the broadcaster), REGISTER
 *         (default true: the broadcaster must then be the FeeRouter's owner).
 */
contract DeployItemFees is Script {
    struct Config {
        FeeRouter feeRouter;
        IPackPricePeg letters;
        uint256 pegPackUsdc;
        address owner;
    }

    function run() external returns (ItemFees fees) {
        Config memory c;
        c.feeRouter = FeeRouter(vm.envAddress("FEE_ROUTER"));
        c.letters = IPackPricePeg(vm.envAddress("LETTERS"));
        c.pegPackUsdc = vm.envOr("PEG_PACK_USDC", uint256(1e6));
        c.owner = vm.envOr("ITEM_FEES_OWNER", msg.sender);
        bool register = vm.envOr("REGISTER", true);

        vm.startBroadcast();
        fees = deploy(c);
        if (register) c.feeRouter.setCollector(address(fees), true);
        vm.stopBroadcast();

        console2.log("ItemFees", address(fees));
    }

    /// @notice Deploy ItemFees on the router's own $WORD, priced at Letters' peg. The peg must read: a
    ///         Letters with no pack price would price every fee at nothing.
    function deploy(Config memory c) public returns (ItemFees fees) {
        require(c.letters.packPrice() > 0, "LETTERS has no pack price");
        IERC20 word = c.feeRouter.word();
        fees = new ItemFees(word, IFeeRouter(address(c.feeRouter)), c.letters, c.pegPackUsdc, c.owner);
    }
}
