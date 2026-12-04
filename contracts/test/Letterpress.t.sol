// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

import {MockERC20} from "./mocks/MockERC20.sol";
import {FeeRouter} from "../src/FeeRouter.sol";
import {Letters} from "../src/Letters.sol";
import {Letterpress, ILetterpressLetters} from "../src/Letterpress.sol";
import {FeeCollector} from "../src/FeeCollector.sol";
import {IFeeRouter, FeeSource} from "../src/interfaces/IFeeRouter.sol";
import {DeployLetterpress} from "../script/DeployLetterpress.s.sol";

contract LetterpressTest is Test {
    bytes32 constant KIND_COMMIT = keccak256("LETTERPRESS_COMMIT");
    bytes32 constant KIND_REVEAL = keccak256("LETTERPRESS_REVEAL");

    MockERC20 word;
    FeeRouter router;
    Letters letters;
    Letterpress press;

    uint256 signerPk = 0xA11CE;
    address signer;
    address treasury = makeAddr("treasury");
    address alice = makeAddr("alice");
    address aliceAlt = makeAddr("aliceAlt");
    address bob = makeAddr("bob");

    uint256 constant PACK_PRICE = 4_250_000e18; // $1 pack -> pressPrice = 2x = 8.5M $WORD
    uint256 constant FID_ALICE = 1001;
    uint256 constant FID_BOB = 2002;

    // Saturday 2026-12-05 00:00:00 UTC
    uint64 constant SAT_DEC_5_2026 = 1796428800;
    // Friday 2026-12-04 18:00:00 UTC (6 hours before Saturday opens)
    uint64 constant FRI_DEC_4_2026 = SAT_DEC_5_2026 - 6 hours;

    uint8 constant IDX_A = 0;
    uint8 constant IDX_E = 4;
    uint8 constant IDX_J = 9;
    uint8 constant IDX_Q = 16;
    uint8 constant IDX_V = 21;
    uint8 constant IDX_X = 23;
    uint8 constant IDX_Z = 25;

    function setUp() public {
        signer = vm.addr(signerPk);
        vm.warp(SAT_DEC_5_2026);

        word = new MockERC20();
        router = new FeeRouter(word, treasury, address(this));
        router.setSplit(FeeSource.PACK_MINT, FeeRouter.Split(7_500, 1_000, 1_000, 500));
        router.setSplit(FeeSource.FORGE, FeeRouter.Split(7_500, 1_000, 1_000, 500));
        router.setBountyCarveBps(1_500);

        uint32[26] memory cap;
        uint32[26] memory fCap;
        for (uint256 i; i < 26; ++i) cap[i] = 1_000;
        // Exact 1.5x Grail caps (total 875)
        fCap[IDX_V] = 387;
        fCap[IDX_Z] = 160;
        fCap[IDX_X] = 148;
        fCap[IDX_J] = 111;
        fCap[IDX_Q] = 69;

        letters = new Letters(
            word,
            IFeeRouter(address(router)),
            cap,
            fCap,
            PACK_PRICE,
            0,
            signer,
            "https://lexigotchi.fun/api/letter/{id}",
            address(this)
        );
        router.setCollector(address(letters), true);

        press = new Letterpress(
            word,
            IFeeRouter(address(router)),
            ILetterpressLetters(address(letters)),
            signer,
            address(this)
        );
        router.setCollector(address(press), true);
        letters.setForger(address(press));

        // Fund players and mint loose lowercase letters via packs
        _fundAndMint(alice, [IDX_E, IDX_E, IDX_E, IDX_E, IDX_E]);
        _fundAndMint(alice, [IDX_A, IDX_E, 14, 17, 18]); // a, e, o, r, s
        _fundAndMint(alice, [IDX_A, IDX_E, 14, 17, 18]);
        _fundAndMint(aliceAlt, [IDX_A, IDX_E, 14, 17, 18]);
        _fundAndMint(bob, [IDX_A, IDX_E, 14, 17, 18]);
    }

    function _fundAndMint(address who, uint8[5] memory draws) internal {
        word.mint(who, 50 * PACK_PRICE);
        vm.startPrank(who);
        word.approve(address(letters), type(uint256).max);
        word.approve(address(press), type(uint256).max);
        letters.setApprovalForAll(address(press), true);
        uint256 cid = letters.commitPack(PACK_PRICE);
        vm.stopPrank();

        uint8[] memory ids = new uint8[](5);
        for (uint256 i; i < 5; ++i) ids[i] = draws[i];
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(letters), block.chainid, cid, who, ids))
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerPk, digest);
        letters.reveal(cid, ids, abi.encodePacked(r, s, v));
    }

    function _signCommit(address buyer, uint256 fid, uint32 winId, uint8 used, uint256 deadline)
        internal
        view
        returns (bytes memory)
    {
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(press), block.chainid, KIND_COMMIT, buyer, fid, winId, used, deadline))
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerPk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _signReveal(uint256 commitId, address buyer, uint8 mintIndex) internal view returns (bytes memory) {
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(press), block.chainid, KIND_REVEAL, commitId, buyer, mintIndex))
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerPk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _commit(address buyer, uint256 fid, uint8[5] memory burns) internal returns (uint256 cid) {
        (, uint32 winId, , ) = press.windowState();
        uint8 used = press.windowUsed(winId, fid);
        uint256 dl = block.timestamp + 10 minutes;
        bytes memory sig = _signCommit(buyer, fid, winId, used, dl);
        uint256 price = press.pressPrice();
        vm.prank(buyer);
        cid = press.commitPress(burns, fid, dl, sig, price);
    }

    function test_weekendScheduleOpensSaturday00UtcFor48Hours() public {
        // Friday 18:00 UTC -> closed, next opens Sat Dec 5 00:00 UTC
        vm.warp(FRI_DEC_4_2026);
        (bool open, uint32 nextId, uint64 opensAt, uint64 closesAt) = press.windowState();
        assertFalse(open);
        assertEq(opensAt, SAT_DEC_5_2026);
        assertEq(closesAt, SAT_DEC_5_2026 + 48 hours);
        assertGt(nextId, 0);

        // Saturday 00:00 UTC -> open with same windowId
        vm.warp(SAT_DEC_5_2026);
        (bool openSat, uint32 satId, uint64 satOpen, uint64 satClose) = press.windowState();
        assertTrue(openSat);
        assertEq(satId, nextId);
        assertEq(satOpen, SAT_DEC_5_2026);
        assertEq(satClose, SAT_DEC_5_2026 + 48 hours);

        // Sunday 23:59:59 UTC -> still open
        vm.warp(SAT_DEC_5_2026 + 48 hours - 1);
        (bool openSunEnd, , , ) = press.windowState();
        assertTrue(openSunEnd);

        // Monday 00:00:00 UTC -> closed, points to next Saturday (+7 days)
        vm.warp(SAT_DEC_5_2026 + 48 hours);
        (bool openMon, uint32 nextWeekId, uint64 nextSat, uint64 nextMon) = press.windowState();
        assertFalse(openMon);
        assertEq(nextWeekId, satId + 1);
        assertEq(nextSat, SAT_DEC_5_2026 + 7 days);
        assertEq(nextMon, SAT_DEC_5_2026 + 7 days + 48 hours);
    }

    function test_pressDuplicateAndDistinctLettersAndRouteFee() public {
        assertEq(press.pressPrice(), 2 * PACK_PRICE);
        assertEq(press.remainingPool(), 875);

        uint256 eBefore = letters.balanceOf(alice, IDX_E);
        uint256 qBefore = letters.balanceOf(alice, IDX_Q);
        uint256 poolBefore = router.poolBalance() + router.bountyBalance();
        uint256 jackpotBefore = router.jackpotBalance();
        uint256 treasuryBefore = word.balanceOf(treasury);

        // Burn five identical E's -> press 1 Q
        uint256 cid = _commit(alice, FID_ALICE, [IDX_E, IDX_E, IDX_E, IDX_E, IDX_E]);
        assertEq(press.pendingCommitOf(alice), cid + 1);

        // Cannot start a second press while an unrevealed commit is still escrowed
        {
            (, uint32 wid2, , ) = press.windowState();
            uint256 dl2 = block.timestamp + 10 minutes;
            bytes memory sig2 = _signCommit(alice, FID_ALICE, wid2, 1, dl2);
            uint256 p2 = press.pressPrice();
            vm.prank(alice);
            vm.expectRevert(Letterpress.PendingCommitExists.selector);
            press.commitPress([IDX_A, IDX_E, 14, 17, 18], FID_ALICE, dl2, sig2, p2);
        }
        assertEq(press.pendingPresses(), 1);
        assertEq(press.remainingPool(), 874);
        assertEq(letters.balanceOf(alice, IDX_E), eBefore - 5);
        assertEq(letters.balanceOf(address(press), IDX_E), 5);

        // Fee routed as 75 / 10 / 10 / 5
        uint256 fee = 2 * PACK_PRICE;
        assertEq((router.poolBalance() + router.bountyBalance()) - poolBefore, (fee * 7_500) / 10_000);
        assertEq(router.jackpotBalance() - jackpotBefore, (fee * 1_000) / 10_000);
        assertEq(word.balanceOf(treasury) - treasuryBefore, (fee * 500) / 10_000);

        // Reveal permissionlessly (relayer calls revealPress)
        bytes memory rSig = _signReveal(cid, alice, IDX_Q);
        vm.prank(bob);
        press.revealPress(cid, IDX_Q, rSig);

        assertEq(press.pendingPresses(), 0);
        assertEq(press.pendingCommitOf(alice), 0);
        assertEq(press.remainingPool(), 874);
        assertEq(letters.balanceOf(address(press), IDX_E), 0);
        assertEq(letters.balanceOf(alice, IDX_Q), qBefore + 1);
        assertEq(letters.forgeMinted(IDX_Q), 1);

        Letterpress.PressCommit memory c = press.getCommit(cid);
        assertTrue(c.revealed);
        assertEq(c.burnIndexes[0], IDX_E);
        assertEq(c.burnIndexes[4], IDX_E);
    }

    function test_twoPressesPerProfileSharedAcrossLinkedWalletsAndResetsNextWeekend() public {
        // Press #1 voucher (used=0) cannot be replayed for Press #2 (used=1)
        (, uint32 winId0, , ) = press.windowState();
        uint256 dl0 = block.timestamp + 10 minutes;
        bytes memory sig0 = _signCommit(alice, FID_ALICE, winId0, 0, dl0);
        uint256 p0 = press.pressPrice();
        vm.prank(alice);
        uint256 c1 = press.commitPress([IDX_E, IDX_E, IDX_E, IDX_E, IDX_E], FID_ALICE, dl0, sig0, p0);
        press.revealPress(c1, IDX_V, _signReveal(c1, alice, IDX_V));

        vm.prank(alice);
        vm.expectRevert(Letterpress.BadSignature.selector);
        press.commitPress([IDX_A, IDX_E, 14, 17, 18], FID_ALICE, dl0, sig0, p0);

        // Press #2 from linked wallet aliceAlt (same fid) -> allowed
        uint256 c2 = _commit(aliceAlt, FID_ALICE, [IDX_A, IDX_E, 14, 17, 18]);
        press.revealPress(c2, IDX_J, _signReveal(c2, aliceAlt, IDX_J));

        // Press #3 same weekend -> reverts AllowanceUsed
        (, uint32 winId, , ) = press.windowState();
        uint256 dl = block.timestamp + 10 minutes;
        bytes memory sig = _signCommit(alice, FID_ALICE, winId, 2, dl);
        uint256 price = press.pressPrice();
        vm.prank(alice);
        vm.expectRevert(Letterpress.AllowanceUsed.selector);
        press.commitPress([IDX_A, IDX_E, 14, 17, 18], FID_ALICE, dl, sig, price);

        // Next weekend -> resets cleanly to 0 / 2
        vm.warp(SAT_DEC_5_2026 + 7 days);
        uint256 c3 = _commit(alice, FID_ALICE, [IDX_A, IDX_E, 14, 17, 18]);
        press.revealPress(c3, IDX_Z, _signReveal(c3, alice, IDX_Z));
        assertEq(letters.balanceOf(alice, IDX_Z), 1);
    }

    function test_closedWindowRefusesCommitButStillAllowsReveal() public {
        uint256 cid = _commit(alice, FID_ALICE, [IDX_A, IDX_E, 14, 17, 18]);

        // Advance past Monday 00:00 UTC close
        vm.warp(SAT_DEC_5_2026 + 48 hours);
        uint256 price = press.pressPrice();
        bytes memory sig = _signCommit(bob, FID_BOB, 9999, 0, block.timestamp + 10 minutes);
        vm.prank(bob);
        vm.expectRevert(Letterpress.WindowClosed.selector);
        press.commitPress([IDX_A, IDX_E, 14, 17, 18], FID_BOB, block.timestamp + 10 minutes, sig, price);

        // Pending press committed before close still reveals cleanly
        press.revealPress(cid, IDX_X, _signReveal(cid, alice, IDX_X));
        assertEq(letters.balanceOf(alice, IDX_X), 1);
    }

    function test_overrideWindowOpensFridayTrialAndOptionalWindowCap() public {
        vm.warp(FRI_DEC_4_2026);
        press.setOverrideWindow(FRI_DEC_4_2026, FRI_DEC_4_2026 + 4 hours, 0);
        press.setLimits(2, 1); // optional batch cap of 1 for this window

        (bool open, uint32 wid, , ) = press.windowState();
        assertTrue(open);
        assertEq(wid, press.OVERRIDE_ID_BASE() + 1);

        uint256 cid = _commit(alice, FID_ALICE, [IDX_A, IDX_E, 14, 17, 18]);
        press.revealPress(cid, IDX_Q, _signReveal(cid, alice, IDX_Q));

        // Second player hits windowCap
        uint256 dl = block.timestamp + 10 minutes;
        uint256 price = press.pressPrice();
        bytes memory sig = _signCommit(bob, FID_BOB, wid, 0, dl);
        vm.prank(bob);
        vm.expectRevert(Letterpress.WindowSoldOut.selector);
        press.commitPress([IDX_A, IDX_E, 14, 17, 18], FID_BOB, dl, sig, price);
    }

    function test_slippageGuardAndUnrevealedRefundSafetyHatch() public {
        // Price moved above maxPrice -> reverts PriceAboveMax
        (, uint32 winId, , ) = press.windowState();
        uint256 dl = block.timestamp + 10 minutes;
        bytes memory sig = _signCommit(alice, FID_ALICE, winId, 0, dl);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(FeeCollector.PriceAboveMax.selector, 2 * PACK_PRICE, 2 * PACK_PRICE - 1));
        press.commitPress([IDX_A, IDX_E, 14, 17, 18], FID_ALICE, dl, sig, 2 * PACK_PRICE - 1);

        // Commit and never reveal -> cannot refund early, CAN refund after 1 hour
        uint256 eBefore = letters.balanceOf(alice, IDX_E);
        uint256 cid = _commit(alice, FID_ALICE, [IDX_E, IDX_E, IDX_E, IDX_E, IDX_E]);
        assertEq(press.pendingCommitOf(alice), cid + 1);

        // Cannot start a second press while an unrevealed commit is still escrowed
        {
            (, uint32 wid2, , ) = press.windowState();
            uint256 dl2 = block.timestamp + 10 minutes;
            bytes memory sig2 = _signCommit(alice, FID_ALICE, wid2, 1, dl2);
            uint256 p2 = press.pressPrice();
            vm.prank(alice);
            vm.expectRevert(Letterpress.PendingCommitExists.selector);
            press.commitPress([IDX_A, IDX_E, 14, 17, 18], FID_ALICE, dl2, sig2, p2);
        }
        assertEq(letters.balanceOf(alice, IDX_E), eBefore - 5);

        vm.prank(alice);
        vm.expectRevert(Letterpress.RefundTooSoon.selector);
        press.recoverUnrevealed(cid);

        vm.warp(block.timestamp + 1 hours);
        vm.prank(alice);
        press.recoverUnrevealed(cid);

        assertEq(letters.balanceOf(alice, IDX_E), eBefore);
        assertEq(press.pendingPresses(), 0);
        assertEq(press.remainingPool(), 875);

        // Cannot reveal after refund
        bytes memory rSig = _signReveal(cid, alice, IDX_Q);
        vm.expectRevert(Letterpress.AlreadySettled.selector);
        press.revealPress(cid, IDX_Q, rSig);
    }

    function test_pauseBlocksCommitsAndAllowsReveals() public {
        uint256 cid = _commit(alice, FID_ALICE, [IDX_A, IDX_E, 14, 17, 18]);
        press.pause();
        (bool open, , , ) = press.windowState();
        assertFalse(open);

        uint256 price = press.pressPrice();
        bytes memory sig = _signCommit(bob, FID_BOB, 1, 0, block.timestamp + 10 minutes);
        vm.prank(bob);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        press.commitPress([IDX_A, IDX_E, 14, 17, 18], FID_BOB, block.timestamp + 10 minutes, sig, price);

        press.revealPress(cid, IDX_V, _signReveal(cid, alice, IDX_V));
        assertEq(letters.balanceOf(alice, IDX_V), 1);
    }

    function test_deployScriptDeploysCleanly() public {
        DeployLetterpress script = new DeployLetterpress();
        Letterpress deployed = script.deploy(
            DeployLetterpress.Config({
                feeRouter: router,
                letters: letters,
                signer: signer,
                owner: address(this)
            })
        );
        assertEq(deployed.owner(), address(this));
        assertEq(deployed.signer(), signer);
        assertEq(deployed.pressPrice(), 2 * PACK_PRICE);
        assertEq(deployed.remainingPool(), 875);
    }
}
