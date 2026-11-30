// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {FeeRouter} from "../src/FeeRouter.sol";
import {Cosmetics} from "../src/Cosmetics.sol";
import {Shop, IPackPricePeg} from "../src/Shop.sol";
import {ICosmetics} from "../src/interfaces/ICosmetics.sol";
import {IFeeRouter, FeeSource} from "../src/interfaces/IFeeRouter.sol";
import {MockUSDC} from "../test/mocks/MockUSDC.sol";
import {MockUsdcWordAdapter, IMintableWord} from "../test/mocks/MockUsdcWordAdapter.sol";

/**
 * @title DeployShopTestnet
 * @notice BASE SEPOLIA ONLY: deploys test USDC (MockUSDC: 6 decimals, Circle's permit domain, a faucet
 *         of 25 a profile a day vouched by the app's signer), the mock route (MockUsdcWordAdapter: test
 *         USDC → test $WORD at a fixed rate, minted, since the Sepolia $WORD's mint() is permissionless),
 *         and the Shop, then registers the Shop with the FeeRouter. The registry is EMPTY: the one test
 *         item is added afterwards through the admin's transaction builder, never here.
 *
 *         The test rate defaults to the peg the Shop's floor reads (Letters' $1 pack price), so a swap
 *         at the test rate always clears the floor.
 *
 *         Required env: FEE_ROUTER, LETTERS, FAUCET_SIGNER (the app's SIGNER key's address).
 *         Optional env: REVENUE_WALLET (default the broadcaster), WORD_PER_USDC (the test rate, $WORD wei
 *                       per 1 USDC), PEG_PACK_USDC (default 1e6), MAX_SLIPPAGE_BPS (default 1000),
 *                       COSMETICS_URI, COSMETICS_CONTRACT_URI, ROYALTY_RECEIVER (default REVENUE_WALLET),
 *                       ROYALTY_BPS (default 250 = 2.5%), SHOP_OWNER (default the broadcaster),
 *                       REGISTER (default true).
 */
contract DeployShopTestnet is Script {
    struct Config {
        FeeRouter feeRouter;
        IPackPricePeg letters;
        address faucetSigner;
        address revenueWallet;
        uint256 wordPerUsdc; // 0 = read the peg
        uint256 pegPackUsdc;
        uint16 maxSlippageBps;
        string cosmeticsUri;
        string cosmeticsContractUri;
        address royaltyReceiver;
        uint96 royaltyBps;
        address owner;
    }

    function run() external returns (Shop shop, Cosmetics cosmetics, MockUSDC usdc, MockUsdcWordAdapter adapter) {
        require(block.chainid != 8453, "never on Base mainnet: this deploys test USDC");
        Config memory c;
        c.feeRouter = FeeRouter(vm.envAddress("FEE_ROUTER"));
        c.letters = IPackPricePeg(vm.envAddress("LETTERS"));
        c.faucetSigner = vm.envAddress("FAUCET_SIGNER");
        c.revenueWallet = vm.envOr("REVENUE_WALLET", msg.sender);
        c.wordPerUsdc = vm.envOr("WORD_PER_USDC", uint256(0));
        c.pegPackUsdc = vm.envOr("PEG_PACK_USDC", uint256(1e6));
        c.maxSlippageBps = uint16(vm.envOr("MAX_SLIPPAGE_BPS", uint256(1_000)));
        c.cosmeticsUri = vm.envOr("COSMETICS_URI", string(""));
        c.cosmeticsContractUri = vm.envOr("COSMETICS_CONTRACT_URI", string(""));
        c.royaltyReceiver = vm.envOr("ROYALTY_RECEIVER", c.revenueWallet);
        c.royaltyBps = uint96(vm.envOr("ROYALTY_BPS", uint256(250)));
        c.owner = vm.envOr("SHOP_OWNER", msg.sender);
        bool register = vm.envOr("REGISTER", true);

        vm.startBroadcast();
        (shop, cosmetics, usdc, adapter) = deploy(c);
        if (register) c.feeRouter.setCollector(address(shop), true);
        vm.stopBroadcast();

        console2.log("MockUSDC           ", address(usdc));
        console2.log("MockUsdcWordAdapter", address(adapter));
        console2.log("Cosmetics          ", address(cosmetics));
        console2.log("Shop               ", address(shop));
        console2.log("test rate ($WORD wei per USDC)", adapter.wordPerUsdc());
    }

    /// @notice The deploy itself, without broadcasting (the tests call it). Leaves the registry empty.
    function deploy(Config memory c)
        public
        returns (Shop shop, Cosmetics cosmetics, MockUSDC usdc, MockUsdcWordAdapter adapter)
    {
        (, uint16 toJackpot,,) = c.feeRouter.splits(FeeSource.SHOP);
        require(toJackpot == 0, "the SHOP split gives the jackpot a share: no shop money goes there");
        usdc = new MockUSDC(c.faucetSigner, c.owner);
        {
            uint256 rate = c.wordPerUsdc != 0 ? c.wordPerUsdc : (c.letters.packPrice() * 1e6) / c.pegPackUsdc;
            adapter = new MockUsdcWordAdapter(usdc, IMintableWord(address(c.feeRouter.word())), rate, c.owner);
        }
        cosmetics = new Cosmetics(c.cosmeticsUri, c.cosmeticsContractUri, c.royaltyReceiver, c.royaltyBps, c.owner);
        shop = _deployShop(c, cosmetics, usdc, adapter);
        cosmetics.setMinter(address(shop), true);
        require(shop.itemCount() == 0, "the Shop deploys with no items");
    }

    function _deployShop(Config memory c, Cosmetics cosmetics, MockUSDC usdc, MockUsdcWordAdapter adapter)
        private
        returns (Shop)
    {
        return new Shop(
            c.feeRouter.word(),
            IFeeRouter(address(c.feeRouter)),
            usdc,
            ICosmetics(address(cosmetics)),
            adapter,
            c.revenueWallet,
            c.letters,
            c.pegPackUsdc,
            c.maxSlippageBps,
            c.owner
        );
    }
}
