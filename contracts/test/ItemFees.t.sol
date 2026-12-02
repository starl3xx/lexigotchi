// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, Vm} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {MockERC20} from "./mocks/MockERC20.sol";
import {FeeRouter} from "../src/FeeRouter.sol";
import {ItemFees} from "../src/ItemFees.sol";
import {IPackPricePeg} from "../src/Shop.sol";
import {IFeeRouter, FeeSource} from "../src/interfaces/IFeeRouter.sol";
import {DeployItemFees} from "../script/DeployItemFees.s.sol";

/// @dev Letters' pack price stand-in: the price keeper's peg ($WORD wei per $1 pack).
contract FeePeg is IPackPricePeg {
    uint256 public packPrice;

    constructor(uint256 p) {
        packPrice = p;
    }

    function set(uint256 p) external {
        packPrice = p;
    }
}

/**
 * The one-time $WORD fee to use a Shop item on a target (decisions.md #90): its price at the peg,
 * its split, paid once per wallet and kept for good, and the owner's settings.
 */
contract ItemFeesTest is Test {
    MockERC20 word;
    FeeRouter router;
    FeePeg peg;
    ItemFees fees;

    address treasury = makeAddr("treasury");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");

    uint256 constant PEG = 4_220_000e18; // $WORD for a $1 pack
    uint256 constant PACK_USDC = 1e6; // the pack's dollar price
    uint256 constant CASE = 7; // a Shop item id: the case
    uint128 constant ONE_DOLLAR = 1e6;
    uint256 constant WORD_ID = uint256(keccak256("crane")); // a word's token id
    uint16 constant CARVE = 1_500; // the bounty's carve from the pool

    function setUp() public {
        word = new MockERC20();
        router = new FeeRouter(word, treasury, address(this));
        // the pack split every paid action shares (decisions.md #19): 75 / 10 / 10 / 5
        router.setSplit(FeeSource.PACK_MINT, FeeRouter.Split(7_500, 1_000, 1_000, 500));
        router.setBountyCarveBps(CARVE);
        peg = new FeePeg(PEG);
        fees = new ItemFees(word, IFeeRouter(address(router)), peg, PACK_USDC, address(this));
        router.setCollector(address(fees), true);
        fees.setFee(CASE, ONE_DOLLAR, FeeSource.PACK_MINT, true);

        for (uint256 i; i < 2; i++) {
            address who = i == 0 ? alice : bob;
            word.mint(who, 100 * PEG);
            vm.prank(who);
            word.approve(address(fees), type(uint256).max);
        }
    }

    function _pay(address who, uint256 itemId, uint256 target) internal returns (uint256) {
        vm.prank(who);
        return fees.pay(itemId, target, type(uint256).max);
    }

    // --- the price ------------------------------------------------------------------------------

    function test_quoteIsTheDollarPriceAtThePeg() public {
        assertEq(fees.quote(CASE), PEG, "$1 is one pack's $WORD");
        fees.setFee(CASE, 2_500_000, FeeSource.PACK_MINT, true); // $2.50
        assertEq(fees.quote(CASE), (PEG * 5) / 2);
        // the peg moves with the price keeper, and the quote with it
        peg.set(PEG / 2);
        assertEq(fees.quote(CASE), (PEG * 5) / 4);
    }

    function test_quoteRevertsWithNoFeeOrNoPeg() public {
        vm.expectRevert(abi.encodeWithSelector(ItemFees.NoFee.selector, 99));
        fees.quote(99);
        fees.setFee(CASE, ONE_DOLLAR, FeeSource.PACK_MINT, false);
        vm.expectRevert(abi.encodeWithSelector(ItemFees.NoFee.selector, CASE));
        fees.quote(CASE);
        fees.setFee(CASE, ONE_DOLLAR, FeeSource.PACK_MINT, true);
        peg.set(0);
        vm.expectRevert(ItemFees.NoPeg.selector);
        fees.quote(CASE);
    }

    // --- paying ---------------------------------------------------------------------------------

    function test_payGoesToTheRouterAndIsSplitLikeAPack() public {
        uint256 supply = word.totalSupply();
        uint256 before = word.balanceOf(alice);
        vm.recordLogs();
        uint256 amount = _pay(alice, CASE, WORD_ID);

        assertEq(amount, PEG);
        assertEq(word.balanceOf(alice), before - PEG, "the payer pays the quote");
        assertEq(word.balanceOf(address(fees)), 0, "nothing is held here");
        // 75% pool (less the bounty's carve), 10% jackpot, 10% burned, 5% treasury
        uint256 pool = (PEG * 7_500) / 10_000;
        uint256 carve = (pool * CARVE) / 10_000;
        assertEq(router.poolBalance(), pool - carve);
        assertEq(router.bountyBalance(), carve);
        assertEq(router.jackpotBalance(), (PEG * 1_000) / 10_000);
        assertEq(word.balanceOf(treasury), (PEG * 500) / 10_000);
        assertEq(supply - word.totalSupply(), (PEG * 1_000) / 10_000, "the burn is a real burn");
        // solvency: the router holds exactly what its buckets owe
        assertEq(word.balanceOf(address(router)), router.poolBalance() + router.jackpotBalance() + router.bountyBalance());

        // the game reads the payment from its event
        Vm.Log[] memory logs = vm.getRecordedLogs();
        bytes32 sig = keccak256("FeePaid(address,uint256,uint256,uint256,uint128,uint8)");
        bool seen;
        for (uint256 i; i < logs.length; i++) {
            if (logs[i].emitter != address(fees) || logs[i].topics[0] != sig) continue;
            seen = true;
            assertEq(address(uint160(uint256(logs[i].topics[1]))), alice);
            assertEq(uint256(logs[i].topics[2]), CASE);
            assertEq(uint256(logs[i].topics[3]), WORD_ID);
            (uint256 wordAmount, uint128 priceUsdc, uint8 source) = abi.decode(logs[i].data, (uint256, uint128, uint8));
            assertEq(wordAmount, PEG);
            assertEq(priceUsdc, ONE_DOLLAR);
            assertEq(source, FeeSource.PACK_MINT);
        }
        assertTrue(seen, "FeePaid");
    }

    function test_paidOnceForGood_perWalletPerTarget() public {
        _pay(alice, CASE, WORD_ID);
        assertTrue(fees.paid(CASE, WORD_ID, alice));
        assertFalse(fees.paid(CASE, WORD_ID, bob));

        // the same wallet can't pay the same fee twice
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(ItemFees.AlreadyPaid.selector, CASE, WORD_ID));
        fees.pay(CASE, WORD_ID, type(uint256).max);

        // another word, or another wallet, is another fee
        _pay(alice, CASE, WORD_ID + 1);
        _pay(bob, CASE, WORD_ID);
        assertTrue(fees.paid(CASE, WORD_ID + 1, alice));
        assertTrue(fees.paid(CASE, WORD_ID, bob));

        // nothing the owner sets clears a payment: not a new price, a switched-off fee, or a new router
        fees.setFee(CASE, 5 * ONE_DOLLAR, FeeSource.ROLL, false);
        FeeRouter next = new FeeRouter(word, treasury, address(this));
        fees.setFeeRouter(IFeeRouter(address(next)));
        assertTrue(fees.paid(CASE, WORD_ID, alice));
    }

    function test_payNeverTakesMoreThanTheCap() public {
        // the payer quoted $1, then the peg doubled before the transaction
        uint256 cap = fees.quote(CASE);
        peg.set(PEG * 2);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(ItemFees.FeeAboveMax.selector, PEG * 2, cap));
        fees.pay(CASE, WORD_ID, cap);
        assertFalse(fees.paid(CASE, WORD_ID, alice));
        // a peg that fell is fine: they pay less
        peg.set(PEG / 2);
        vm.prank(alice);
        assertEq(fees.pay(CASE, WORD_ID, cap), PEG / 2);
    }

    function test_payRevertsAndRecordsNothing_whenItCannotRoute() public {
        // a fee nobody can pay
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(ItemFees.NoFee.selector, 99));
        fees.pay(99, WORD_ID, type(uint256).max);
        // a router that doesn't count this contract as a collector
        router.setCollector(address(fees), false);
        vm.prank(alice);
        vm.expectRevert(FeeRouter.NotCollector.selector);
        fees.pay(CASE, WORD_ID, type(uint256).max);
        assertFalse(fees.paid(CASE, WORD_ID, alice));
        router.setCollector(address(fees), true);
        // a source the router doesn't know: the router's own check refuses it
        fees.setFee(CASE, ONE_DOLLAR, FeeSource.COUNT, true);
        vm.prank(alice);
        vm.expectRevert(FeeRouter.BadSource.selector);
        fees.pay(CASE, WORD_ID, type(uint256).max);
        assertFalse(fees.paid(CASE, WORD_ID, alice));
    }

    function test_noPaymentWhilePaused() public {
        fees.pause();
        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        fees.pay(CASE, WORD_ID, type(uint256).max);
        fees.unpause();
        _pay(alice, CASE, WORD_ID);
    }

    function test_aFeeIsReusable_anotherItemAnotherPriceAnotherSplit() public {
        uint256 other = 12;
        router.setSplit(FeeSource.ROLL, FeeRouter.Split(10_000, 0, 0, 0));
        fees.setFee(other, 3 * ONE_DOLLAR, FeeSource.ROLL, true);
        uint256 amount = _pay(alice, other, 42);
        assertEq(amount, 3 * PEG);
        uint256 pool = 3 * PEG;
        assertEq(router.poolBalance() + router.bountyBalance(), pool, "booked against the item's own source");
        assertFalse(fees.paid(CASE, 42, alice), "one item's payment is not another's");
    }

    function test_payingWorksAfterTheRouterAndPegMove() public {
        FeeRouter next = new FeeRouter(word, treasury, address(this));
        next.setSplit(FeeSource.PACK_MINT, FeeRouter.Split(7_500, 1_000, 1_000, 500));
        next.setCollector(address(fees), true);
        fees.setFeeRouter(IFeeRouter(address(next)));
        FeePeg peg2 = new FeePeg(PEG * 3);
        fees.setPeg(peg2, 2e6); // a $2 pack now
        assertEq(fees.quote(CASE), (PEG * 3) / 2);
        _pay(alice, CASE, WORD_ID);
        assertGt(next.poolBalance(), 0);
        assertEq(router.poolBalance(), 0);
    }

    // --- the owner ------------------------------------------------------------------------------

    function test_onlyTheOwnerSetsAnything() public {
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        fees.setFee(CASE, 1, FeeSource.PACK_MINT, true);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        fees.setFeeRouter(IFeeRouter(address(router)));
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        fees.setPeg(peg, PACK_USDC);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        fees.pause();
        vm.stopPrank();
    }

    function test_settingsRefuseNonsense() public {
        vm.expectRevert(ItemFees.ZeroPrice.selector);
        fees.setFee(CASE, 0, FeeSource.PACK_MINT, true);
        fees.setFee(CASE, 0, FeeSource.PACK_MINT, false); // switching a fee off with no price is fine
        vm.expectRevert(ItemFees.ZeroAddress.selector);
        fees.setFeeRouter(IFeeRouter(address(0)));
        vm.expectRevert(ItemFees.ZeroAddress.selector);
        fees.setPeg(IPackPricePeg(address(0)), PACK_USDC);
        vm.expectRevert(ItemFees.NoPeg.selector);
        fees.setPeg(peg, 0);
        vm.expectRevert(ItemFees.ZeroAddress.selector);
        new ItemFees(IERC20(address(0)), IFeeRouter(address(router)), peg, PACK_USDC, address(this));
    }

    // --- the deploy script ----------------------------------------------------------------------

    function test_deployScript_wiresTheRoutersWordAndThePeg_andSetsNoFee() public {
        DeployItemFees script = new DeployItemFees();
        address owner = makeAddr("owner");
        ItemFees f = script.deploy(DeployItemFees.Config(router, peg, PACK_USDC, owner));
        assertEq(address(f.word()), address(word));
        assertEq(address(f.feeRouter()), address(router));
        assertEq(address(f.pegSource()), address(peg));
        assertEq(f.pegPackUsdc(), PACK_USDC);
        assertEq(f.owner(), owner);
        (uint128 price,, bool active) = f.fees(CASE);
        assertEq(price, 0);
        assertFalse(active, "a fee is set once its item is listed");
        // a Letters with no pack price would price every fee at nothing
        peg.set(0);
        vm.expectRevert(bytes("LETTERS has no pack price"));
        script.deploy(DeployItemFees.Config(router, peg, PACK_USDC, owner));
    }

    // --- fuzz -----------------------------------------------------------------------------------

    function testFuzz_payKeepsTheRouterSolvent(uint128 priceUsdc, uint96 pack, uint256 target) public {
        priceUsdc = uint128(bound(priceUsdc, 1, 1_000e6)); // up to $1,000
        pack = uint96(bound(pack, 1, PEG * 10));
        peg.set(pack);
        fees.setFee(CASE, priceUsdc, FeeSource.PACK_MINT, true);
        uint256 expected = (uint256(priceUsdc) * pack) / PACK_USDC;
        vm.assume(expected <= word.balanceOf(alice));
        if (expected == 0) {
            // a fee that rounds to no $WORD is refused, never free
            vm.prank(alice);
            vm.expectRevert(ItemFees.NoPeg.selector);
            fees.pay(CASE, target, type(uint256).max);
            assertFalse(fees.paid(CASE, target, alice));
            return;
        }
        uint256 amount = _pay(alice, CASE, target);
        assertEq(amount, expected);
        assertEq(word.balanceOf(address(router)), router.poolBalance() + router.jackpotBalance() + router.bountyBalance());
        assertEq(word.balanceOf(address(fees)), 0);
        assertTrue(fees.paid(CASE, target, alice));
    }
}
