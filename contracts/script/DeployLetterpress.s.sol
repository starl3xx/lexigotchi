// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {FeeRouter} from "../src/FeeRouter.sol";
import {Letters} from "../src/Letters.sol";
import {Letterpress, ILetterpressLetters} from "../src/Letterpress.sol";
import {IFeeRouter} from "../src/interfaces/IFeeRouter.sol";

/**
 * @title DeployLetterpress
 * @notice Deploys the recurring weekend Letterpress beside an existing Lexigotchi suite.
 *
 *         Required env:
 *           FEE_ROUTER  — deployed FeeRouter address
 *           LETTERS     — deployed Letters address (must have forgeCaps > 0 and packPrice > 0)
 *           SIGNER      — backend outcome/voucher signer address
 *
 *         Optional env:
 *           LETTERPRESS_OWNER — initialOwner (default: broadcaster; pass the Ledger address when
 *                               deploying from a hot deployer so ownership lands on the Ledger)
 *           WIRE              — default false (true only if broadcaster owns FeeRouter and Letters;
 *                               when owner is a Ledger, keep false and sign setCollector + setForger
 *                               from the Ledger after verifying the deployed address)
 */
contract DeployLetterpress is Script {
    struct Config {
        FeeRouter feeRouter;
        Letters letters;
        address signer;
        address owner;
    }

    function run() external returns (Letterpress press) {
        Config memory c;
        c.feeRouter = FeeRouter(vm.envAddress("FEE_ROUTER"));
        c.letters = Letters(vm.envAddress("LETTERS"));
        c.signer = vm.envAddress("SIGNER");
        c.owner = vm.envOr("LETTERPRESS_OWNER", msg.sender);
        bool wire = vm.envOr("WIRE", false);

        vm.startBroadcast();
        press = deploy(c);
        if (wire) {
            c.feeRouter.setCollector(address(press), true);
            c.letters.setForger(address(press));
        }
        vm.stopBroadcast();

        console2.log("Letterpress", address(press));
        console2.log("  owner", c.owner);
        console2.log("  signer", c.signer);
        console2.log("  remainingPool", press.remainingPool());
        console2.log("  pressPrice", press.pressPrice());
    }

    function deploy(Config memory c) public returns (Letterpress press) {
        require(c.letters.packPrice() > 0, "LETTERS has no pack price");
        IERC20 word = c.feeRouter.word();
        press = new Letterpress(
            word,
            IFeeRouter(address(c.feeRouter)),
            ILetterpressLetters(address(c.letters)),
            c.signer,
            c.owner
        );
    }
}
