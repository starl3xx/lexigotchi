// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, Vm} from "forge-std/Test.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {IERC2981} from "@openzeppelin/contracts/interfaces/IERC2981.sol";
import {IERC20Errors, IERC721Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";

import {MockERC20} from "./mocks/MockERC20.sol";
import {MockSwapRouter} from "./mocks/MockSwapRouter.sol";
import {LettersHarness} from "./harness/LettersHarness.sol";

import {FeeRouter} from "../src/FeeRouter.sol";
import {Letters} from "../src/Letters.sol";
import {MerkleEpochs} from "../src/MerkleEpochs.sol";
import {Words} from "../src/Words.sol";
import {Rolls} from "../src/Rolls.sol";
import {Staking} from "../src/Staking.sol";
import {Prestige} from "../src/Prestige.sol";
import {AnswerChain} from "../src/AnswerChain.sol";
import {Jackpot} from "../src/Jackpot.sol";
import {YieldDistributor} from "../src/YieldDistributor.sol";
import {Bounty} from "../src/Bounty.sol";
import {SaleFees} from "../src/SaleFees.sol";
import {RepegKeeper} from "../src/RepegKeeper.sol";
import {FeeCollector} from "../src/FeeCollector.sol";
import {IFeeRouter, FeeSource} from "../src/interfaces/IFeeRouter.sol";
import {ILetters} from "../src/interfaces/ILetters.sol";
import {IWords, CaseState} from "../src/interfaces/IWords.sol";
import {IStaking} from "../src/interfaces/IStaking.sol";

/// @notice Full-system integration tests for the Lexigotchi contracts. Deploys and wires every
///         contract exactly as the deploy script does, then exercises the load-bearing invariants:
///         four-bucket solvency, one-word-one-NFT + case-as-state, fail-is-a-no-op rolls, pity keyed
///         on the beneficial owner, hunger-gated jackpot, the pre-committed AnswerChain, monotonic
///         prestige, and the Merkle-epoch yield/bounty distributors.
/// ERC-7572 (contract-level metadata), with the owner's setter, as Words and Letters both carry it.
interface IContractURI {
    function contractURI() external view returns (string memory);
    function setContractURI(string calldata uri) external;
}

contract LexigotchiTest is Test {
    MockERC20 word;
    MockSwapRouter swap;
    FeeRouter feeRouter;
    LettersHarness letters;
    Words words;
    Rolls rolls;
    Staking staking;
    Prestige prestige;
    AnswerChain answerChain;
    Jackpot jackpot;
    YieldDistributor yield_;
    Bounty bounty;

    uint256 constant SIGNER_PK = 0xA11CE;
    /// @dev The most a test call agrees to pay: no cap. The caps have their own tests (decisions.md #116).
    uint256 constant MAX = type(uint256).max;
    address signer;
    address keeper = makeAddr("keeper");
    address treasury = makeAddr("treasury");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address priceKeeperHot = makeAddr("priceKeeper");

    uint256 constant PACK = 100e18;
    uint256 constant DAILY = 5e18;
    uint256 constant ROLL = 25e18;
    uint256 constant CLAIM = 50e18;
    uint256 constant SNACK = 2e18;
    uint256 constant PRESTIGE_FEE = 25e18;

    // 4 dictionary words → a 4-leaf Merkle tree (all-distinct letters, easy to fund).
    string[4] WORDS_ = ["CRANE", "MOTEL", "GRAPE", "BLAZE"];
    bytes32 dictRoot;
    bytes32[4] leaves;

    function setUp() public {
        signer = vm.addr(SIGNER_PK);
        word = new MockERC20();
        swap = new MockSwapRouter(word, 1e12);
        feeRouter = new FeeRouter(word, treasury, address(this));

        uint32[26] memory cap;
        uint32[26] memory fCap;
        for (uint8 i = 0; i < 26; i++) {
            cap[i] = 1000;
        }
        // Separate Forge caps on the 5 Grails (Q=16, J=9, X=23, Z=25, V=21).
        fCap[16] = 2; // Q
        fCap[9] = 3; // J
        fCap[23] = 4; // X
        fCap[25] = 5; // Z
        fCap[21] = 6; // V
        letters = new LettersHarness(word, feeRouter, cap, fCap, PACK, DAILY, signer, "ipfs://letters/", address(this));

        _buildTree();
        words = new Words(word, feeRouter, ILetters(address(letters)), dictRoot, CLAIM, _ladder(), signer, address(this));
        rolls = new Rolls(word, feeRouter, ILetters(address(letters)), IWords(address(words)), ROLL, signer);
        staking = new Staking(word, feeRouter, IWords(address(words)), SNACK, 1 days, 3 days, signer, address(this));
        prestige =
            new Prestige(word, feeRouter, IWords(address(words)), IStaking(address(staking)), 5, PRESTIGE_FEE, SNACK, signer);

        bytes32 head = keccak256(abi.encode("CRANE", keccak256("salt1"), bytes32(0)));
        answerChain = new AnswerChain(head, keeper, address(this));
        jackpot = new Jackpot(feeRouter, IWords(address(words)), IStaking(address(staking)), answerChain, keeper, address(this));
        yield_ = new YieldDistributor(word, feeRouter, keeper, address(this));
        bounty = new Bounty(word, feeRouter, keeper, address(this));

        // wiring
        feeRouter.setCollector(address(letters), true);
        feeRouter.setCollector(address(words), true);
        feeRouter.setCollector(address(rolls), true);
        feeRouter.setCollector(address(staking), true);
        feeRouter.setCollector(address(prestige), true);
        feeRouter.setPayers(address(yield_), address(jackpot), address(bounty));
        _setSplits();
        letters.setUpgrader(address(rolls), true); // loose-letter rolls
        letters.setUpgrader(address(words), true); // escrowed-letter rolls (burn/mint on escrow)
        letters.setSwapRouter(swap);
        words.setRolls(address(rolls));
        words.setPrestige(address(prestige));
        rolls.setStaking(IStaking(address(staking)));
        answerChain.setKeeper(address(jackpot)); // Jackpot reveals + resolves atomically

        word.mint(alice, 1e30);
        word.mint(bob, 1e30);
    }

    // ---------------------------------------------------------------------------------------------
    // FeeRouter — four-bucket split + solvency
    // ---------------------------------------------------------------------------------------------

    function test_FeeRouter_splitsAndSolvency() public {
        // deliver a fee as the (mock) PACK collector path: alice pays a pack, reveal not needed here
        _approveAll(alice);
        uint256 supplyBefore = word.totalSupply();
        vm.prank(alice);
        letters.commitPack(MAX);

        // pack split = 75/10/10/5 (pool/jackpot/burn/treasury, decisions.md #19)
        assertEq(feeRouter.poolBalance(), (PACK * 7500) / 10000, "pool");
        assertEq(feeRouter.jackpotBalance(), (PACK * 1000) / 10000, "jackpot");
        assertEq(word.balanceOf(treasury), (PACK * 500) / 10000, "treasury");
        assertEq(supplyBefore - word.totalSupply(), (PACK * 1000) / 10000, "burned (totalSupply drop)");

        // invariant: held $WORD >= sum of the live buckets
        assertGe(
            word.balanceOf(address(feeRouter)),
            feeRouter.poolBalance() + feeRouter.jackpotBalance() + feeRouter.bountyBalance(),
            "solvency"
        );
    }

    /// The word-sale fee: Seaport pays it to SaleFees as a plain transfer; flush() routes it to the pool.
    function test_SaleFees_flushRoutesSaleFeesToThePool() public {
        SaleFees sf = new SaleFees(word, feeRouter);
        uint256 fee = 5e18;
        vm.prank(alice);
        word.transfer(address(sf), fee); // what a Seaport fill does with the fee item

        // Not a collector yet: flush reverts and the fee waits.
        vm.expectRevert(FeeRouter.NotCollector.selector);
        sf.flush();
        assertEq(word.balanceOf(address(sf)), fee, "the fee waits until the router registers SaleFees");

        feeRouter.setCollector(address(sf), true);
        uint256 pool0 = feeRouter.poolBalance();
        uint256 treasury0 = word.balanceOf(treasury);
        vm.prank(bob); // anyone may flush
        assertEq(sf.flush(), fee);
        assertEq(feeRouter.poolBalance() - pool0, fee, "all of it reaches the Rewards Pool");
        assertEq(word.balanceOf(treasury), treasury0, "none to Treasury");
        assertEq(word.balanceOf(address(sf)), 0, "nothing left behind");
        assertEq(sf.flush(), 0, "an empty flush is a no-op");

        // With the bounty carve on, the pool share is carved like any other.
        feeRouter.setBountyCarveBps(1500);
        vm.prank(alice);
        word.transfer(address(sf), 1e18);
        uint256 bounty0 = feeRouter.bountyBalance();
        sf.flush();
        assertEq(feeRouter.bountyBalance() - bounty0, 0.15e18, "15% carve to the bounty");
        assertEq(feeRouter.poolBalance() - pool0 - fee, 0.85e18, "85% to the pool");
    }

    function test_FeeRouter_rollAndClaimRakeIs10Pct() public {
        // The jackpot's share stays 10% (launch decision #3 cut it from 25%), and rewards first
        // (decisions.md #19) makes every paid action 75 / 10 / 10 / 5. Pin all four legs so neither
        // the jackpot share nor the split can silently drift.
        feeRouter.setCollector(address(this), true);
        uint256 amt = 1e18;

        // ROLL split = 75 / 10 / 10 / 5
        word.mint(address(this), amt);
        word.transfer(address(feeRouter), amt);
        uint256 jp = feeRouter.jackpotBalance();
        uint256 pool = feeRouter.poolBalance();
        uint256 supply = word.totalSupply();
        uint256 tre = word.balanceOf(treasury);
        feeRouter.route(FeeSource.ROLL, amt);
        assertEq(feeRouter.jackpotBalance() - jp, (amt * 1000) / 10000, "roll jackpot 10%");
        assertEq(feeRouter.poolBalance() - pool, (amt * 7500) / 10000, "roll pool 75%");
        assertEq(supply - word.totalSupply(), (amt * 1000) / 10000, "roll burn 10% (supply drop)");
        assertEq(word.balanceOf(treasury) - tre, (amt * 500) / 10000, "roll treasury 5%");

        // CLAIM split = 75 / 10 / 10 / 5
        word.mint(address(this), amt);
        word.transfer(address(feeRouter), amt);
        jp = feeRouter.jackpotBalance();
        pool = feeRouter.poolBalance();
        supply = word.totalSupply();
        tre = word.balanceOf(treasury);
        feeRouter.route(FeeSource.CLAIM, amt);
        assertEq(feeRouter.jackpotBalance() - jp, (amt * 1000) / 10000, "claim jackpot 10%");
        assertEq(feeRouter.poolBalance() - pool, (amt * 7500) / 10000, "claim pool 75%");
        assertEq(supply - word.totalSupply(), (amt * 1000) / 10000, "claim burn 10% (supply drop)");
        assertEq(word.balanceOf(treasury) - tre, (amt * 500) / 10000, "claim treasury 5%");
    }

    function test_FeeRouter_payoutsCapAtBucketBalance() public {
        _approveAll(alice);
        vm.prank(alice);
        letters.commitPack(MAX);
        uint256 pot = feeRouter.jackpotBalance();

        // jackpotPayer (the jackpot contract) is the only authorized caller; impersonate it
        vm.prank(address(jackpot));
        uint256 paid = feeRouter.payFromJackpot(bob, pot * 10); // ask for more than exists
        assertEq(paid, pot, "capped at balance");
        assertEq(feeRouter.jackpotBalance(), 0, "drained, not negative");
    }

    function test_FeeRouter_onlyCollectorCanRoute() public {
        word.mint(address(this), 1e18);
        word.transfer(address(feeRouter), 1e18);
        vm.expectRevert(FeeRouter.NotCollector.selector);
        feeRouter.route(FeeSource.ROLL, 1e18);
    }

    function test_FeeRouter_seedPoolAndBounty() public {
        // owner (this test contract) tops up the Pool and Bounty buckets directly.
        word.mint(address(this), 10e18);
        word.approve(address(feeRouter), type(uint256).max);

        feeRouter.seed(0, 3e18); // Rewards Pool
        assertEq(feeRouter.poolBalance(), 3e18, "pool seeded");
        feeRouter.seed(2, 2e18); // Bounty
        assertEq(feeRouter.bountyBalance(), 2e18, "bounty seeded");

        // solvency invariant preserved: held >= sum of live buckets
        assertGe(
            word.balanceOf(address(feeRouter)),
            feeRouter.poolBalance() + feeRouter.jackpotBalance() + feeRouter.bountyBalance(),
            "solvency"
        );

        // seed() must NOT make seeded $WORD claimable as an unaccounted fee through route():
        // it raised both balanceOf and accounted by `amount`, so the surplus check is untouched.
        feeRouter.setCollector(address(this), true);
        vm.expectRevert(FeeRouter.FeeNotDelivered.selector);
        feeRouter.route(FeeSource.ROLL, 1e18);

        // the jackpot is intentionally NOT seedable (lottery-compliance: it self-funds from fees)
        vm.expectRevert(FeeRouter.JackpotNotSeedable.selector);
        feeRouter.seed(1, 1e18);
        // any other invalid bucket id reverts distinctly
        vm.expectRevert(FeeRouter.BadBucket.selector);
        feeRouter.seed(5, 1e18);

        // owner-only — pin the exact access-control revert (not a stray transfer/allowance revert)
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        feeRouter.seed(0, 1e18);
    }

    // ---------------------------------------------------------------------------------------------
    // Letters — pack mint commit/reveal, caps, daily FID gate
    // ---------------------------------------------------------------------------------------------

    function test_PackMint_commitReveal_mintsFiveLowercase() public {
        _approveAll(alice);
        vm.prank(alice);
        uint256 id = letters.commitPack(MAX);

        uint8[] memory draw = new uint8[](5);
        for (uint8 i = 0; i < 5; i++) {
            draw[i] = i; // the signer's demand-mirrored draw (A..E here)
        }
        letters.reveal(id, draw, _signPack(id, alice, draw));

        uint256 total;
        for (uint8 i = 0; i < 26; i++) {
            total += letters.balanceOf(alice, i); // lowercase ids 0..25
        }
        assertEq(total, 5, "five lowercase letters");
    }

    function test_PackReveal_badSignatureReverts() public {
        _approveAll(alice);
        vm.prank(alice);
        uint256 id = letters.commitPack(MAX);
        uint8[] memory draw = new uint8[](5);
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(letters), block.chainid, id, alice, draw))
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(0xBEEF, digest); // wrong key
        vm.expectRevert(Letters.BadSignature.selector);
        letters.reveal(id, draw, abi.encodePacked(r, s, v));
    }

    function test_DailyMint_fidGate() public {
        _approveAll(alice);
        uint256 fid = 6500;
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _signDaily(alice, fid, deadline);

        vm.prank(alice);
        letters.commitDaily(fid, deadline, sig, MAX);
        assertEq(letters.dailyUsed(fid), uint32(block.timestamp / 1 days) + 1, "marked used today");

        // second use same day reverts
        vm.prank(alice);
        vm.expectRevert(Letters.DailyAlreadyUsed.selector);
        letters.commitDaily(fid, deadline, sig, MAX);
    }

    function test_DailyMint_badSignatureReverts() public {
        _approveAll(alice);
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _signDaily(bob, 1, deadline); // signed for bob, used by alice
        vm.prank(alice);
        vm.expectRevert(Letters.BadSignature.selector);
        letters.commitDaily(1, deadline, sig, MAX);
    }

    // ---------------------------------------------------------------------------------------------
    // Letters — free campaign vouchers (free daily + one-time free pack), signer-gated, zero cost
    // ---------------------------------------------------------------------------------------------

    function test_FreeDaily_mintsFreeAndSharesGate() public {
        uint256 fid = 6500;
        uint256 deadline = block.timestamp + 1 hours;
        uint256 poolBefore = feeRouter.poolBalance();

        vm.prank(alice);
        uint256 id = letters.commitDailyFree(fid, deadline, _signFreeDaily(alice, fid, deadline));

        assertEq(feeRouter.poolBalance(), poolBefore, "no fee routed (free)");
        assertEq(word.balanceOf(address(letters)), 0, "no residual $WORD");
        assertEq(letters.dailyUsed(fid), uint32(block.timestamp / 1 days) + 1, "daily gate marked");

        // the unchanged reveal still draws exactly one capped lowercase
        uint8[] memory draw = new uint8[](1);
        draw[0] = 2; // 'c'
        letters.reveal(id, draw, _signPack(id, alice, draw));
        assertEq(letters.balanceOf(alice, 2), 1, "one lowercase minted");

        // shares the one-per-FID-per-day gate with the PAID daily (either path reverts the same day)
        vm.prank(alice);
        vm.expectRevert(Letters.DailyAlreadyUsed.selector);
        letters.commitDailyFree(fid, deadline, _signFreeDaily(alice, fid, deadline));
        vm.prank(alice);
        vm.expectRevert(Letters.DailyAlreadyUsed.selector);
        letters.commitDaily(fid, deadline, _signDaily(alice, fid, deadline), MAX);
    }

    function test_FreeDaily_rejectsWrongWalletKindAndExpiry() public {
        uint256 fid = 6500;
        uint256 deadline = block.timestamp + 1 hours;

        // voucher signed for bob, redeemed by alice
        vm.prank(alice);
        vm.expectRevert(Letters.BadSignature.selector);
        letters.commitDailyFree(fid, deadline, _signFreeDaily(bob, fid, deadline));

        // a PAID daily voucher cannot be replayed onto the free path (kind-tag separation)
        vm.prank(alice);
        vm.expectRevert(Letters.BadSignature.selector);
        letters.commitDailyFree(fid, deadline, _signDaily(alice, fid, deadline));

        // expired deadline
        vm.warp(deadline + 1);
        vm.prank(alice);
        vm.expectRevert(Letters.AllowanceExpired.selector);
        letters.commitDailyFree(fid, deadline, _signFreeDaily(alice, fid, deadline));
    }

    /// decisions.md #21: the free pack signs under the daily's key namespaces, so X keys (2^162 | id)
    /// and Coinbase-verified keys (2^160 | address) reach `freePackClaimed` with no contract change:
    /// the key is an opaque uint256 the signer blesses, once per key.
    function test_FreePack_acceptsXAndCoinbaseKeys() public {
        uint256 deadline = block.timestamp + 1 hours;
        uint256 xKey = (uint256(1) << 162) | 1234567;
        uint256 cbKey = (uint256(1) << 160) | uint256(uint160(alice));

        vm.prank(alice);
        letters.commitPackFree(xKey, xKey, deadline, _signFreePack(alice, xKey, xKey, deadline));
        assertTrue(letters.freePackClaimed(xKey), "an X key takes the pack");
        assertFalse(letters.freePackClaimed(1234567), "a FID with the same low bits is untouched");

        vm.prank(alice);
        letters.commitPackFree(cbKey, cbKey, deadline, _signFreePack(alice, cbKey, cbKey, deadline));
        assertTrue(letters.freePackClaimed(cbKey), "a Coinbase key takes the pack");

        vm.prank(alice);
        vm.expectRevert(Letters.FreePackAlreadyClaimed.selector);
        letters.commitPackFree(xKey, xKey, deadline, _signFreePack(alice, xKey, xKey, deadline));
    }

    function test_FreePack_mintsFiveOnceFree() public {
        uint256 fid = 6500;
        uint256 deadline = block.timestamp + 1 hours;
        uint256 poolBefore = feeRouter.poolBalance();

        vm.prank(alice);
        uint256 id = letters.commitPackFree(fid, 1, deadline, _signFreePack(alice, fid, 1, deadline));

        assertEq(feeRouter.poolBalance(), poolBefore, "no fee routed (free)");
        assertTrue(letters.freePackClaimed(fid), "claimed flag set");

        uint8[] memory draw = new uint8[](5);
        for (uint8 i = 0; i < 5; i++) {
            draw[i] = i;
        }
        letters.reveal(id, draw, _signPack(id, alice, draw));
        uint256 total;
        for (uint8 i = 0; i < 26; i++) {
            total += letters.balanceOf(alice, i);
        }
        assertEq(total, 5, "five lowercase minted");

        // one-time: a second claim reverts even with a fresh nonce
        vm.prank(alice);
        vm.expectRevert(Letters.FreePackAlreadyClaimed.selector);
        letters.commitPackFree(fid, 2, deadline, _signFreePack(alice, fid, 2, deadline));
    }

    function test_FreePack_killSwitchKindAndWallet() public {
        uint256 fid = 7000;
        uint256 deadline = block.timestamp + 1 hours;

        // setFreePackOpen is owner-only
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        letters.setFreePackOpen(false);

        // a closed campaign rejects claims; re-opening restores them
        letters.setFreePackOpen(false);
        vm.prank(alice);
        vm.expectRevert(Letters.FreePackClosed.selector);
        letters.commitPackFree(fid, 1, deadline, _signFreePack(alice, fid, 1, deadline));
        letters.setFreePackOpen(true);

        // voucher signed for bob, redeemed by alice
        vm.prank(alice);
        vm.expectRevert(Letters.BadSignature.selector);
        letters.commitPackFree(fid, 1, deadline, _signFreePack(bob, fid, 1, deadline));

        // a free-DAILY voucher cannot be replayed as a free-PACK (kind-tag separation)
        vm.prank(alice);
        vm.expectRevert(Letters.BadSignature.selector);
        letters.commitPackFree(fid, 1, deadline, _signFreeDaily(alice, fid, deadline));
    }

    // ---------------------------------------------------------------------------------------------
    // Letters — ETH auto-swap mint paths (v0.2 §4): swap ETH→$WORD, route the price, refund excess
    // ---------------------------------------------------------------------------------------------

    function test_PackMintETH_swapsRefundsAndRoutes() public {
        // rate is 1e12 $WORD/wei; 1.5e8 wei → 150e18 out, packPrice 100e18, so 50e18 refunds.
        uint256 value = 15e7; // 1.5e8 wei
        uint256 out = value * swap.rate();
        assertEq(out, 150e18, "mock swap output");

        uint256 before = word.balanceOf(alice); // alice pays ETH, not $WORD
        vm.deal(alice, 1 ether);
        uint256 supplyBefore = word.totalSupply();
        vm.prank(alice);
        uint256 id = letters.commitPackETH{value: value}(PACK, block.timestamp + 1 hours); // minWordOut = packPrice

        // the swap mints $WORD to the collector; only the surplus over packPrice is refunded
        assertEq(word.balanceOf(alice) - before, out - PACK, "excess $WORD refunded to buyer");
        // packPrice routed through the PACK_MINT split (75/10/10/5 = pool/jackpot/burn/treasury)
        assertEq(feeRouter.poolBalance(), (PACK * 7500) / 10000, "pool");
        assertEq(feeRouter.jackpotBalance(), (PACK * 1000) / 10000, "jackpot");
        assertEq(word.balanceOf(treasury), (PACK * 500) / 10000, "treasury");
        // burn reduces supply; supply also rose by the swap mint `out`, so isolate the burn
        assertEq(supplyBefore + out - word.totalSupply(), (PACK * 1000) / 10000, "burned (supply drop)");
        // nothing stranded in the collector, and a real pack commit was created
        assertEq(word.balanceOf(address(letters)), 0, "no residual $WORD held");
        assertEq(letters.commitCount(), id + 1, "commit recorded");
    }

    function test_PackMintETH_exactOutputNoRefund() public {
        // out == packPrice → the `if (refund > 0)` branch is skipped, buyer gets nothing back
        uint256 value = 1e8; // → 100e18 out == packPrice
        uint256 before = word.balanceOf(alice);
        vm.deal(alice, 1 ether);
        vm.prank(alice);
        letters.commitPackETH{value: value}(PACK, block.timestamp + 1 hours);
        assertEq(word.balanceOf(alice), before, "no refund on an exact swap");
        assertEq(feeRouter.poolBalance(), (PACK * 7500) / 10000, "pool funded");
        assertEq(word.balanceOf(address(letters)), 0, "no residual $WORD held");
    }

    function test_PackMintETH_insufficientOutputReverts() public {
        // out (50e18) < packPrice (100e18) → Letters reverts after the looser router slippage check
        uint256 value = 5e7; // → 50e18 out
        vm.deal(alice, 1 ether);
        vm.prank(alice);
        vm.expectRevert(Letters.InsufficientSwapOutput.selector);
        letters.commitPackETH{value: value}(0, block.timestamp + 1 hours); // minWordOut = 0 so the mock doesn't revert first
    }

    function test_PackMintETH_forwardsMinWordOut() public {
        // minWordOut is passed straight to the router; an unmeetable bound reverts inside the swap
        uint256 value = 1e8; // → 100e18 out
        vm.deal(alice, 1 ether);
        vm.prank(alice);
        vm.expectRevert(bytes("slippage"));
        letters.commitPackETH{value: value}(200e18, block.timestamp + 1 hours); // demand more than the swap yields
    }

    function test_PackMintETH_expiredDeadlineReverts() public {
        // a stale ETH-pack tx past its deadline reverts rather than swapping at a later, stale price
        uint256 value = 1e8; // → 100e18 out == packPrice (would otherwise succeed)
        vm.deal(alice, 1 ether);
        uint256 deadline = block.timestamp;
        vm.warp(block.timestamp + 1); // now one second past the deadline
        vm.prank(alice);
        vm.expectRevert(Letters.AllowanceExpired.selector);
        letters.commitPackETH{value: value}(PACK, deadline);
    }

    function test_DailyMintETH_swapsRefundsRoutesAndGatesFid() public {
        uint256 fid = 6500;
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _signDaily(alice, fid, deadline);

        uint256 value = 8e6; // → 8e18 out, dailyPrice 5e18, so 3e18 refunds
        uint256 before = word.balanceOf(alice);
        vm.deal(alice, 1 ether);

        vm.expectEmit(true, true, false, true, address(letters));
        emit Letters.DailyMinted(fid, alice, uint32(block.timestamp / 1 days));
        vm.prank(alice);
        letters.commitDailyETH{value: value}(fid, deadline, sig, DAILY);

        assertEq(letters.dailyUsed(fid), uint32(block.timestamp / 1 days) + 1, "FID marked used today");
        assertEq(word.balanceOf(alice) - before, (value * swap.rate()) - DAILY, "excess $WORD refunded");
        assertEq(feeRouter.poolBalance(), (DAILY * 7500) / 10000, "pool funded via daily split");
        assertEq(word.balanceOf(address(letters)), 0, "no residual $WORD held");

        // a second ETH daily for the same FID on the same day is still gated
        vm.deal(alice, 1 ether);
        vm.prank(alice);
        vm.expectRevert(Letters.DailyAlreadyUsed.selector);
        letters.commitDailyETH{value: value}(fid, deadline, sig, DAILY);
    }

    function test_DailyMintETH_insufficientOutputReverts() public {
        uint256 fid = 42;
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _signDaily(alice, fid, deadline);
        vm.deal(alice, 1 ether);
        vm.prank(alice);
        vm.expectRevert(Letters.InsufficientSwapOutput.selector);
        letters.commitDailyETH{value: 2e6}(fid, deadline, sig, 0); // → 2e18 out < dailyPrice
    }

    function test_SetSwapRouter_onlyOwner() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        letters.setSwapRouter(swap);
    }

    // ---------------------------------------------------------------------------------------------
    // Words — claim (one-per-word, case derived), dissolve (recover + free name)
    // ---------------------------------------------------------------------------------------------

    function test_Claim_oneWordOneNFT_caseDerived() public {
        uint256 tokenId = _claimLower(alice, 0); // CRANE
        assertEq(words.ownerOf(tokenId), alice, "alice owns it");
        assertEq(uint8(words.caseOf(tokenId)), uint8(CaseState.Lowercase), "lowercase");
        assertEq(tokenId, uint256(keccak256(bytes("CRANE"))), "tokenId = keccak(word)");

        // claiming the same word again is unrepresentable
        _fundLower(bob, "CRANE");
        vm.startPrank(bob);
        word.approve(address(words), type(uint256).max);
        letters.setApprovalForAll(address(words), true);
        vm.expectRevert(Words.AlreadyClaimed.selector);
        words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);
        vm.stopPrank();
    }

    function test_Claim_rejectsNonDictionaryWord() public {
        _fundLower(alice, "ZZZZZ");
        vm.startPrank(alice);
        word.approve(address(words), type(uint256).max);
        letters.setApprovalForAll(address(words), true);
        vm.expectRevert(Words.NotInDictionary.selector);
        words.claim("ZZZZZ", 0, _salt("ZZZZZ"), 0, _proof(0), MAX); // wrong proof / not a leaf
        vm.stopPrank();
    }

    function test_Dissolve_recoversLettersAndFreesName() public {
        uint256 tokenId = _claimLower(alice, 0); // CRANE
        vm.prank(alice);
        words.dissolve(tokenId, "CRANE");

        assertFalse(words.exists(tokenId), "burned");
        // the five lowercase letters are back
        assertEq(letters.balanceOf(alice, 2), 1, "C back");
        assertEq(letters.balanceOf(alice, 4), 1, "E back");
        // name is re-claimable
        _fundLower(bob, "CRANE");
        vm.startPrank(bob);
        word.approve(address(words), type(uint256).max);
        letters.setApprovalForAll(address(words), true);
        uint256 reId = words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);
        vm.stopPrank();
        assertEq(words.ownerOf(reId), bob, "bob re-claimed");
    }

    // A word may be claimed in any mix of cases (decisions.md, "Mixed-case claims"). CRANE with its
    // C and A raised: mask bits 0 and 2.
    uint8 internal constant C_A_RAISED = 0x05;

    function _fundCraneMixed(address who) internal {
        letters.mintUpper(who, 2, 1); // C
        letters.mintLower(who, 17, 1); // r
        letters.mintUpper(who, 0, 1); // A
        letters.mintLower(who, 13, 1); // n
        letters.mintLower(who, 4, 1); // e
    }

    function test_Claim_mixedCase_escrowsEachLetterInItsCase() public {
        _fundCraneMixed(alice);
        _approveAll(alice);
        uint256 id = uint256(keccak256(bytes("CRANE")));
        vm.expectEmit(true, true, false, true, address(words));
        emit Words.Claimed(id, alice, "CRANE", C_A_RAISED);
        vm.prank(alice);
        uint256 tokenId = words.claim("CRANE", 0, _salt("CRANE"), C_A_RAISED, _proof(0), MAX);

        assertEq(uint8(words.caseOf(tokenId)), uint8(CaseState.Mixed), "starts Mixed");
        (uint8 c, bool cUp) = words.escrowLetter(tokenId, 0);
        (uint8 r, bool rUp) = words.escrowLetter(tokenId, 1);
        assertEq(c, 2, "C at 0");
        assertTrue(cUp, "C is raised");
        assertEq(r, 17, "r at 1");
        assertFalse(rUp, "r is not");
        // Each letter left in the case it was named in.
        assertEq(letters.balanceOf(address(words), 2 + 26), 1, "UPPERCASE C escrowed");
        assertEq(letters.balanceOf(address(words), 17), 1, "lowercase r escrowed");
        assertEq(letters.balanceOf(alice, 2 + 26) + letters.balanceOf(alice, 17), 0, "alice has neither");

        // Dissolving gives each one back in its case.
        vm.prank(alice);
        words.dissolve(tokenId, "CRANE");
        assertEq(letters.balanceOf(alice, 2 + 26), 1, "UPPERCASE C back");
        assertEq(letters.balanceOf(alice, 0 + 26), 1, "UPPERCASE A back");
        assertEq(letters.balanceOf(alice, 4), 1, "lowercase e back");
    }

    function test_Claim_mixedCase_needsEachLetterInItsNamedCase() public {
        _fundLower(alice, "CRANE"); // all lowercase: no UPPERCASE C to escrow
        _approveAll(alice);
        vm.prank(alice);
        vm.expectRevert();
        words.claim("CRANE", 0, _salt("CRANE"), C_A_RAISED, _proof(0), MAX);
    }

    function test_Claim_rejectsMaskBeyondFivePositions() public {
        _fundLower(alice, "CRANE");
        _approveAll(alice);
        vm.prank(alice);
        vm.expectRevert(Words.BadCaseMask.selector);
        words.claim("CRANE", 0, _salt("CRANE"), 0x20, _proof(0), MAX);
    }

    // ---------------------------------------------------------------------------------------------
    // Metadata + royalty signal — Words tokenURI (owner-set base), EIP-2981 on both token contracts
    // ---------------------------------------------------------------------------------------------

    // ---------------------------------------------------------------------------------------------
    // Words — the first-day gate (decisions.md, "Reserved word sets")
    // ---------------------------------------------------------------------------------------------

    /// A gated word reverts without a voucher, and with a bad, expired, or someone else's voucher;
    /// it claims with a good one.
    function test_Gate_gatedWordNeedsAGoodVoucher() public {
        vm.warp(1755000000);
        uint256 id = _tokenId("CRANE");
        uint64 until = uint64(block.timestamp + 1 days);
        words.setGate(_ids(id), until);
        assertEq(words.gatedUntil(id), until);
        _fundLower(alice, "CRANE");
        _approveAll(alice);
        uint256 dl = block.timestamp + 600;

        // No voucher: the plain claim is refused while the gate is up.
        vm.prank(alice);
        vm.expectRevert(Words.VoucherRequired.selector);
        words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);

        // Another key's signature.
        vm.prank(alice);
        vm.expectRevert(Words.BadSignature.selector);
        _claimV("CRANE", 0, 0, _proof(0), dl, _signClaimAs(0xBADBAD, address(words), alice, id, dl));

        // Someone else's voucher: bob's, read out of the mempool, is no use to alice.
        bytes memory bobs = _signClaim(bob, id, dl);
        vm.prank(alice);
        vm.expectRevert(Words.BadSignature.selector);
        _claimV("CRANE", 0, 0, _proof(0), dl, bobs);

        // A voucher for another word.
        bytes memory forMotel = _signClaim(alice, _tokenId("MOTEL"), dl);
        vm.prank(alice);
        vm.expectRevert(Words.BadSignature.selector);
        _claimV("CRANE", 0, 0, _proof(0), dl, forMotel);

        // A deadline other than the one signed.
        bytes memory good = _signClaim(alice, id, dl);
        vm.prank(alice);
        vm.expectRevert(Words.BadSignature.selector);
        words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), dl + 1, good, MAX);

        // A voucher made out to another contract (another deployment's Words), same signer.
        vm.prank(alice);
        vm.expectRevert(Words.BadSignature.selector);
        _claimV("CRANE", 0, 0, _proof(0), dl, _signClaimAs(SIGNER_PK, address(staking), alice, id, dl));

        // Nothing at all where the signature goes.
        vm.prank(alice);
        vm.expectRevert(); // OpenZeppelin's own "invalid signature length"
        _claimV("CRANE", 0, 0, _proof(0), dl, "");

        // Expired.
        vm.warp(dl + 1);
        vm.prank(alice);
        vm.expectRevert(Words.VoucherExpired.selector);
        _claimV("CRANE", 0, 0, _proof(0), dl, good);

        // A good one, still inside the gate.
        uint256 dl2 = block.timestamp + 600;
        bytes memory fresh = _signClaim(alice, id, dl2);
        vm.expectEmit(true, true, false, true, address(words));
        emit Words.Claimed(id, alice, "CRANE", 0);
        vm.prank(alice);
        assertEq(words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), dl2, fresh, MAX), id);
        assertEq(words.ownerOf(id), alice);
    }

    /// After `gatedUntil` anyone claims, as they always could: with no voucher, or with one that
    /// is no longer looked at.
    function test_Gate_opensToEveryoneAfterGatedUntil() public {
        vm.warp(1755000000);
        uint256 crane = _tokenId("CRANE");
        uint256 motel = _tokenId("MOTEL");
        uint256[] memory ids = new uint256[](2);
        ids[0] = crane;
        ids[1] = motel;
        uint64 until = uint64(block.timestamp + 1 days);
        words.setGate(ids, until);

        vm.warp(until - 1); // the last gated second
        _fundLower(alice, "CRANE");
        _approveAll(alice);
        vm.prank(alice);
        vm.expectRevert(Words.VoucherRequired.selector);
        words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);

        vm.warp(until); // open
        vm.prank(alice);
        words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);
        assertEq(words.ownerOf(crane), alice);

        // A claim sent with a voucher just as the gate lifts doesn't fail for the voucher: an
        // expired one, signed by nobody, is simply not read.
        _fundLower(bob, "MOTEL");
        _approveAll(bob);
        vm.prank(bob);
        words.claim("MOTEL", 0, _salt("MOTEL"), 0, _proof(1), 0, hex"00", MAX);
        assertEq(words.ownerOf(motel), bob);
    }

    /// The owner can't gate a claimed word, or past the cap, and nobody else can gate at all.
    function test_Gate_ownerLimits() public {
        vm.warp(1755000000);
        uint256 crane = _claimLower(alice, 0);
        uint256 motel = _tokenId("MOTEL");

        vm.expectRevert(Words.AlreadyClaimed.selector);
        words.setGate(_ids(crane), uint64(block.timestamp + 1 days));
        // ...even as one of several: the whole call is refused, and nothing is gated.
        uint256[] memory ids = new uint256[](2);
        ids[0] = motel;
        ids[1] = crane;
        vm.expectRevert(Words.AlreadyClaimed.selector);
        words.setGate(ids, uint64(block.timestamp + 1 days));
        assertEq(words.gatedUntil(motel), 0);

        // The cap: exactly MAX_GATE ahead is allowed, a second more is not.
        uint64 cap = uint64(block.timestamp) + words.MAX_GATE();
        vm.expectRevert(Words.GateTooLong.selector);
        words.setGate(_ids(motel), cap + 1);
        words.setGate(_ids(motel), cap);
        assertEq(words.gatedUntil(motel), cap);

        // Only the owner.
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        words.setGate(_ids(motel), uint64(block.timestamp + 1));

        // The owner can lift a gate early (a past time, or 0), and the event says what was set.
        vm.expectEmit(false, false, false, true, address(words));
        emit Words.Gated(_ids(motel), 0);
        words.setGate(_ids(motel), 0);
        _fundLower(bob, "MOTEL");
        _approveAll(bob);
        vm.prank(bob);
        words.claim("MOTEL", 0, _salt("MOTEL"), 0, _proof(1), MAX);
    }

    function testFuzz_Gate_neverPastTheCap(uint64 until) public {
        vm.warp(1755000000);
        uint256 id = _tokenId("GRAPE");
        if (until > block.timestamp + words.MAX_GATE()) {
            vm.expectRevert(Words.GateTooLong.selector);
            words.setGate(_ids(id), until);
        } else {
            words.setGate(_ids(id), until);
            assertEq(words.gatedUntil(id), until);
            assertLe(uint256(words.gatedUntil(id)), block.timestamp + 7 days);
        }
    }

    /// A release: the gate FIRST, on words the root doesn't hold yet, THEN the root. From the root's
    /// first block the word needs a voucher; there is no moment when it is claimable without one.
    function test_Gate_releaseSetsTheGateBeforeTheRoot() public {
        vm.warp(1755000000);
        uint256 id = _tokenId("CRANE");
        bytes32 n23 = _hashPair(leaves[2], leaves[3]);
        words.setDictionaryRoot(_hashPair(leaves[1], n23)); // CRANE held back
        _fundLower(alice, "CRANE");
        _approveAll(alice);

        words.setGate(_ids(id), uint64(block.timestamp + 1 days)); // 1: the gate, on a word not in the root
        vm.prank(alice);
        vm.expectRevert(Words.NotInDictionary.selector); // still held back
        words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);

        words.setDictionaryRoot(dictRoot); // 2: the release
        vm.prank(alice);
        vm.expectRevert(Words.VoucherRequired.selector); // released, and gated from its first block
        words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);

        uint256 dl = block.timestamp + 600;
        bytes memory sig = _signClaim(alice, id, dl);
        vm.prank(alice);
        _claimV("CRANE", 0, 0, _proof(0), dl, sig);
        assertEq(words.ownerOf(id), alice);
    }

    /// A voucher carries no nonce. Used twice it is the same wallet claiming the same word again
    /// after dissolving it: nobody else gains a word, and the wallet holds the one word it was
    /// vouched for. The gate stays on a dissolved word until its time passes.
    function test_Gate_voucherReuseIsTheSameWalletAndWordOnly() public {
        vm.warp(1755000000);
        uint256 id = _tokenId("CRANE");
        words.setGate(_ids(id), uint64(block.timestamp + 1 days));
        _fundLower(alice, "CRANE");
        _approveAll(alice);
        uint256 dl = block.timestamp + 600;
        bytes memory sig = _signClaim(alice, id, dl);

        vm.prank(alice);
        _claimV("CRANE", 0, 0, _proof(0), dl, sig);
        vm.prank(alice);
        vm.expectRevert(Words.AlreadyClaimed.selector); // a held word is never claimed twice
        _claimV("CRANE", 0, 0, _proof(0), dl, sig);

        vm.prank(alice);
        words.dissolve(id, "CRANE");
        // Dissolved: free again, and STILL gated. Bob needs a voucher of his own...
        _fundLower(bob, "CRANE");
        _approveAll(bob);
        vm.prank(bob);
        vm.expectRevert(Words.VoucherRequired.selector);
        words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);
        vm.prank(bob);
        vm.expectRevert(Words.BadSignature.selector);
        _claimV("CRANE", 0, 0, _proof(0), dl, sig);
        // ...and alice's own still claims her the same word, until its deadline.
        vm.prank(alice);
        _claimV("CRANE", 0, 0, _proof(0), dl, sig);
        assertEq(words.ownerOf(id), alice);
    }

    /// An ungated word claims exactly as a claim without the gate would: the same selector and
    /// arguments, the same event, the same escrow, fee, and token, and the same reverts in the same
    /// order.
    function test_Gate_ungatedClaimIsUnchanged() public {
        vm.warp(1755000000);
        // The selector the app calls (decisions.md #60 added the tier, #108 the salt, #116 the most the
        // caller pays; the gate added nothing).
        assertEq(bytes4(keccak256("claim(string,uint8,bytes32,uint8,bytes32[],uint256)")), bytes4(0x549c0c4e));
        uint256 id = _tokenId("CRANE");
        assertEq(words.gatedUntil(id), 0, "never gated");

        // The reverts, in the order they were always checked.
        vm.startPrank(alice);
        vm.expectRevert(Words.WrongLength.selector);
        words.claim("CRAN", 0, _salt("CRAN"), 0, _proof(0), MAX);
        vm.expectRevert(Words.BadCaseMask.selector);
        words.claim("CRANE", 0, _salt("CRANE"), 0x20, _proof(0), MAX);
        vm.expectRevert(Words.NotInDictionary.selector);
        words.claim("ZZZZZ", 0, _salt("ZZZZZ"), 0, _proof(0), MAX);
        vm.stopPrank();

        _fundLower(alice, "CRANE");
        _approveAll(alice);
        uint256 balBefore = word.balanceOf(alice);
        // By the raw call the app sends: the word, its tier, its salt, the case mask, the proof, the fee shown.
        vm.expectEmit(true, true, false, true, address(words));
        emit Words.Claimed(id, alice, "CRANE", 0);
        vm.prank(alice);
        (bool ok, bytes memory ret) =
            address(words).call(
                abi.encodeWithSelector(bytes4(0x549c0c4e), "CRANE", uint8(0), _salt("CRANE"), uint8(0), _proof(0), CLAIM)
            );
        assertTrue(ok);
        assertEq(abi.decode(ret, (uint256)), id);
        assertEq(words.ownerOf(id), alice);
        assertEq(balBefore - word.balanceOf(alice), CLAIM, "the claim fee, once");
        assertEq(letters.balanceOf(address(words), uint256(uint8(bytes1("C")) - 65)), 1, "letters escrowed");
        assertEq(words.claimedAt(id), uint64(block.timestamp));
        (uint8 li, bool up) = words.escrowLetter(id, 0);
        assertEq(li, 2);
        assertFalse(up);

        vm.prank(bob);
        vm.expectRevert(Words.AlreadyClaimed.selector);
        words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);

        // The other overload on an ungated word is the same claim: the voucher isn't read.
        _fundLower(bob, "MOTEL");
        _approveAll(bob);
        vm.prank(bob);
        words.claim("MOTEL", 0, _salt("MOTEL"), 0, _proof(1), 0, "", MAX);
        assertEq(words.ownerOf(_tokenId("MOTEL")), bob);
    }

    /// The claim signer: set at deploy, changed only by the owner, never to nobody.
    /// The owner's metadata refresh (ERC-4906; decisions.md "Collab sets"): an event per word
    /// named, in order, and nothing else. It changes no state, moves no token, and is the
    /// owner's alone.
    function test_MetadataRefresh_emitsForEachWordAndChangesNothing() public {
        vm.warp(1755000000);
        uint256 crane = _claimLower(alice, 0);
        uint256 motel = _tokenId("MOTEL"); // nobody holds it: naming it is harmless
        uint256[] memory ids = new uint256[](3);
        ids[0] = motel;
        ids[1] = crane;
        ids[2] = crane; // named twice: two events, as asked

        vm.recordLogs();
        words.refreshMetadata(ids);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 3, "one event per id, and no other event");
        for (uint256 i = 0; i < logs.length; i++) {
            assertEq(logs[i].emitter, address(words));
            assertEq(logs[i].topics.length, 1);
            assertEq(logs[i].topics[0], keccak256("MetadataUpdate(uint256)"));
            assertEq(abi.decode(logs[i].data, (uint256)), ids[i]);
        }

        // Nothing moved: the holder, the unheld word, the gate, and the root are as they were.
        assertEq(words.ownerOf(crane), alice);
        assertFalse(words.exists(motel));
        assertEq(words.gatedUntil(motel), 0);
        assertEq(words.balanceOf(alice), 1);

        // An empty list is no event and no revert.
        vm.recordLogs();
        words.refreshMetadata(new uint256[](0));
        assertEq(vm.getRecordedLogs().length, 0);

        // The owner's alone: a holder can't send it, even for their own word.
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        words.refreshMetadata(_ids(crane));
    }

    function test_MetadataRefresh_allWordsAtOnce() public {
        vm.recordLogs();
        words.refreshAllMetadata();
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 1);
        assertEq(logs[0].emitter, address(words));
        assertEq(logs[0].topics[0], keccak256("BatchMetadataUpdate(uint256,uint256)"));
        (uint256 from, uint256 to) = abi.decode(logs[0].data, (uint256, uint256));
        assertEq(from, 0);
        assertEq(to, type(uint256).max);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        words.refreshAllMetadata();

        // ERC-4906 is still what the contract says it speaks.
        assertTrue(words.supportsInterface(bytes4(0x49064906)));
    }

    // --- collection metadata (decisions.md #73) ---------------------------------------------------

    /// The names explorers and wallets show. ERC-1155 has none of its own, so Letters carries them.
    function test_CollectionNames() public view {
        assertEq(words.name(), "Lexigotchi Words");
        assertEq(words.symbol(), "LEXIWORD");
        assertEq(letters.name(), "Lexigotchi Letters");
        assertEq(letters.symbol(), "LEXILETTER");
        assertEq(letters.LETTER_IDS(), 52);
    }

    /// ERC-7572 on both: empty until set; the owner sets it, `ContractURIUpdated()` says so, and
    /// nobody else can. It touches nothing else (the token URIs stay as they were).
    function test_ContractURI_ownerSetsItAndSaysSo() public {
        address[2] memory tokens = [address(words), address(letters)];
        for (uint256 t = 0; t < 2; t++) {
            IContractURI c = IContractURI(tokens[t]);
            assertEq(c.contractURI(), "");
            vm.recordLogs();
            c.setContractURI("https://lexigotchi.fun/api/collection/x");
            Vm.Log[] memory logs = vm.getRecordedLogs();
            assertEq(logs.length, 1, "one event, nothing else");
            assertEq(logs[0].emitter, tokens[t]);
            assertEq(logs[0].topics.length, 1);
            assertEq(logs[0].topics[0], keccak256("ContractURIUpdated()"));
            assertEq(logs[0].data.length, 0);
            assertEq(c.contractURI(), "https://lexigotchi.fun/api/collection/x");

            vm.prank(alice);
            vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
            c.setContractURI("https://evil.example/");
            assertEq(c.contractURI(), "https://lexigotchi.fun/api/collection/x");
        }
        assertEq(letters.uri(0), "ipfs://letters/", "the letters' own URI is untouched");
    }

    /// ERC-1155: a URI change MUST emit `URI` per id. `setURI` emits it for all 52, in id order,
    /// with the new template, and `uri` agrees with the latest event.
    function test_LettersSetURI_emitsTheUriEventForEveryLetter() public {
        string memory next = "https://lexigotchi.fun/api/letter/{id}";
        vm.recordLogs();
        letters.setURI(next);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 52);
        for (uint256 i = 0; i < 52; i++) {
            assertEq(logs[i].emitter, address(letters));
            assertEq(logs[i].topics[0], keccak256("URI(string,uint256)"));
            assertEq(uint256(logs[i].topics[1]), i, "the id is the indexed topic");
            assertEq(abi.decode(logs[i].data, (string)), next);
        }
        assertEq(letters.uri(51), next);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        letters.setURI("https://evil.example/{id}");
    }

    /// The letters' refresh: one `URI` event per id named, with the current URI, and nothing else.
    /// No balance moves, the URI stays, and it is the owner's alone.
    function test_LettersRefreshMetadata_emitsForEachIdAndChangesNothing() public {
        uint256[] memory ids = new uint256[](3);
        ids[0] = 0;
        ids[1] = 51;
        ids[2] = 99; // outside 0..51: harmless to name
        vm.recordLogs();
        letters.refreshMetadata(ids);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 3, "one event per id, and no other event");
        for (uint256 i = 0; i < 3; i++) {
            assertEq(logs[i].topics[0], keccak256("URI(string,uint256)"));
            assertEq(uint256(logs[i].topics[1]), ids[i]);
            assertEq(abi.decode(logs[i].data, (string)), "ipfs://letters/");
        }
        assertEq(letters.uri(0), "ipfs://letters/");

        vm.recordLogs();
        letters.refreshMetadata(new uint256[](0));
        assertEq(vm.getRecordedLogs().length, 0);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        letters.refreshMetadata(ids);
    }

    function test_Gate_claimSigner() public {
        vm.warp(1755000000);
        assertEq(words.claimSigner(), signer);
        vm.expectRevert(Words.ZeroAddress.selector);
        new Words(word, feeRouter, ILetters(address(letters)), dictRoot, CLAIM, _ladder(), address(0), address(this));

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        words.setClaimSigner(alice);
        vm.expectRevert(Words.ZeroAddress.selector);
        words.setClaimSigner(address(0));

        uint256 newPk = 0xC0FFEE;
        vm.expectEmit(false, false, false, true, address(words));
        emit Words.ClaimSignerSet(vm.addr(newPk));
        words.setClaimSigner(vm.addr(newPk));

        // The old signer's vouchers stop, the new one's work.
        uint256 id = _tokenId("CRANE");
        words.setGate(_ids(id), uint64(block.timestamp + 1 days));
        _fundLower(alice, "CRANE");
        _approveAll(alice);
        uint256 dl = block.timestamp + 600;
        bytes memory old = _signClaim(alice, id, dl);
        vm.prank(alice);
        vm.expectRevert(Words.BadSignature.selector);
        _claimV("CRANE", 0, 0, _proof(0), dl, old);
        vm.prank(alice);
        _claimV("CRANE", 0, 0, _proof(0), dl, _signClaimAs(newPk, address(words), alice, id, dl));
    }

    /// A voucher of another kind from the same key can't pass for a gated claim: a free-snack
    /// voucher, a daily-letter voucher, and a raw signature over the same fields without the kind.
    function test_Gate_noOtherVoucherPassesForOne() public {
        vm.warp(1755000000);
        uint256 id = _tokenId("CRANE");
        words.setGate(_ids(id), uint64(block.timestamp + 1 days));
        _fundLower(alice, "CRANE");
        _approveAll(alice);
        uint256 dl = block.timestamp + 600;

        bytes memory snack = _signSnack(alice, alice, alice, dl);
        bytes memory daily = _signDaily(alice, id, dl);
        (uint8 v, bytes32 r, bytes32 ss) = vm.sign(
            SIGNER_PK,
            MessageHashUtils.toEthSignedMessageHash(keccak256(abi.encode(address(words), block.chainid, alice, id, dl)))
        );
        bytes memory noKind = abi.encodePacked(r, ss, v);
        bytes[3] memory others = [snack, daily, noKind];
        for (uint256 i = 0; i < 3; i++) {
            vm.prank(alice);
            vm.expectRevert(Words.BadSignature.selector);
            _claimV("CRANE", 0, 0, _proof(0), dl, others[i]);
        }
    }

    /// Another chain's voucher is no use here: the chain id is in what is signed.
    function test_Gate_voucherIsForThisChainOnly() public {
        vm.warp(1755000000);
        uint256 id = _tokenId("CRANE");
        words.setGate(_ids(id), uint64(block.timestamp + 1 days));
        _fundLower(alice, "CRANE");
        _approveAll(alice);
        uint256 dl = block.timestamp + 600;
        bytes memory sig = _signClaim(alice, id, dl); // signed on this chain id
        vm.chainId(block.chainid + 1);
        vm.prank(alice);
        vm.expectRevert(Words.BadSignature.selector);
        _claimV("CRANE", 0, 0, _proof(0), dl, sig);
    }

    function test_Words_tokenURI_ownerSetBase() public {
        uint256 tokenId = _claimLower(alice, 0); // CRANE
        assertEq(words.tokenURI(tokenId), "", "blank until the owner sets a base URI");

        words.setBaseURI("https://lexigotchi.fun/api/word/");
        assertEq(
            words.tokenURI(tokenId),
            string.concat("https://lexigotchi.fun/api/word/", Strings.toString(tokenId)),
            "baseURI + decimal tokenId"
        );

        // an unclaimed word has no token, hence no URI
        uint256 unclaimed = uint256(keccak256(bytes("BLAZE")));
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, unclaimed));
        words.tokenURI(unclaimed);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        words.setBaseURI("x");
    }

    function test_RoyaltySignal_bothTokenContracts() public {
        // as the deploy script wires it: 2.5% → treasury, a SIGNAL only (open composability)
        letters.setDefaultRoyalty(treasury, 250);
        words.setDefaultRoyalty(treasury, 250);

        (address rcv, uint256 amt) = words.royaltyInfo(uint256(keccak256(bytes("CRANE"))), 1000e18);
        assertEq(rcv, treasury, "Words royalty to treasury");
        assertEq(amt, 25e18, "2.5% of the sale price");
        (rcv, amt) = letters.royaltyInfo(0, 1000e18);
        assertEq(rcv, treasury, "Letters royalty to treasury");
        assertEq(amt, 25e18, "2.5% of the sale price");

        assertTrue(words.supportsInterface(type(IERC2981).interfaceId), "Words signals 2981");
        assertTrue(letters.supportsInterface(type(IERC2981).interfaceId), "Letters signals 2981");

        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        words.setDefaultRoyalty(alice, 250);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        letters.setDefaultRoyalty(alice, 250);
        vm.stopPrank();
    }

    // ---------------------------------------------------------------------------------------------
    // Rolls — fail is a no-op, pity keying, escrow mutation / case progression
    // ---------------------------------------------------------------------------------------------

    function test_LooseRoll_failIsNoop_thenSuccessUpgrades() public {
        _fundLower(alice, "AAAAA"); // 5 lowercase A (idx 0)
        _approveAll(alice);

        // commit + reveal FAIL → no upgrade, pity bumps, asset untouched
        vm.prank(alice);
        uint256 id0 = rolls.commitLooseRoll(0, MAX);
        rolls.reveal(id0, false, _signRoll(id0, alice, 0, false));
        assertEq(letters.balanceOf(alice, 0), 5, "still 5 lowercase A");
        assertEq(letters.balanceOf(alice, 26), 0, "no uppercase A");
        assertEq(rolls.pityOf(alice, 0), 1, "pity bumped");

        // commit + reveal SUCCESS → one A raised, pity reset
        vm.prank(alice);
        uint256 id1 = rolls.commitLooseRoll(0, MAX);
        rolls.reveal(id1, true, _signRoll(id1, alice, 0, true));
        assertEq(letters.balanceOf(alice, 0), 4, "one A consumed");
        assertEq(letters.balanceOf(alice, 26), 1, "one uppercase A");
        assertEq(rolls.pityOf(alice, 0), 0, "pity reset");
    }

    function test_Reveal_badSignatureReverts() public {
        _fundLower(alice, "AAAAA");
        _approveAll(alice);
        vm.prank(alice);
        uint256 id = rolls.commitLooseRoll(0, MAX);
        // sign with the wrong key
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(rolls), block.chainid, id, alice, uint8(0), true))
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(0xBEEF, digest);
        vm.expectRevert(Rolls.BadSignature.selector);
        rolls.reveal(id, true, abi.encodePacked(r, s, v));
    }

    function test_WordRoll_caseProgressionAndPityKeyedToBeneficialOwner() public {
        uint256 tokenId = _claimLower(alice, 0); // CRANE lowercase
        _approveAll(alice);

        // raise position 0 (C) — Mixed
        vm.prank(alice);
        uint256 id0 = rolls.commitWordRoll(tokenId, 0, MAX);
        rolls.reveal(id0, true, _signRoll(id0, alice, 2, true)); // C = idx 2
        assertEq(uint8(words.caseOf(tokenId)), uint8(CaseState.Mixed), "mixed after one");

        // stake it, then a word-roll must still be authorized by the BENEFICIAL owner (alice),
        // not the staking contract that now holds the NFT
        vm.startPrank(alice);
        words.approve(address(staking), tokenId);
        staking.stake(tokenId);
        vm.stopPrank();
        assertEq(words.ownerOf(tokenId), address(staking), "staking custodies the NFT");
        assertEq(rolls.beneficialOwnerOf(tokenId), alice, "alice is still the beneficial owner");

        vm.prank(bob);
        vm.expectRevert(Rolls.NotBeneficialOwner.selector);
        rolls.commitWordRoll(tokenId, 1, MAX); // bob can't roll alice's staked word

        // raise the remaining four to reach UPPERCASE
        uint8[4] memory pos = [uint8(1), 2, 3, 4];
        uint8[4] memory li = [uint8(17), 0, 13, 4]; // R,A,N,E
        for (uint256 k = 0; k < 4; k++) {
            vm.prank(alice);
            uint256 id = rolls.commitWordRoll(tokenId, pos[k], MAX);
            rolls.reveal(id, true, _signRoll(id, alice, li[k], true));
        }
        assertEq(uint8(words.caseOf(tokenId)), uint8(CaseState.Uppercase), "fully raised");
    }

    // ---------------------------------------------------------------------------------------------
    // Staking + Jackpot + AnswerChain
    // ---------------------------------------------------------------------------------------------

    function test_Jackpot_paysStakedFedHolder_elseRollsOver() public {
        // A real date from the start: resolve is once per UTC day and foundry's default timestamp
        // is day 0, which the guard treats as spent — and staking's lastFed must be set in the
        // same era or the warp would make the word ancient-hungry.
        vm.warp(1755000000);
        // fund the pot
        _approveAll(bob);
        vm.prank(bob);
        letters.commitPack(MAX); // routes a jackpot share

        uint256 tokenId = _claimLower(alice, 0); // CRANE (the day's answer)
        vm.startPrank(alice);
        words.approve(address(staking), tokenId);
        staking.stake(tokenId);
        vm.stopPrank();

        uint256 pot = feeRouter.jackpotBalance();
        uint256 before = word.balanceOf(alice);
        // reveal + resolve today's word atomically
        vm.prank(keeper);
        bool won = jackpot.resolve("CRANE", keccak256("salt1"), bytes32(0));
        assertTrue(won, "staked + fed holder wins");
        assertEq(word.balanceOf(alice) - before, pot, "paid the full pot");
        assertEq(feeRouter.jackpotBalance(), 0, "pot emptied");
    }

    /// Reserved word sets (decisions.md, "Reserved word sets"): a word is held back by being left
    /// out of the dictionary root, and the pre-committed answer list may still draw it. Nobody can
    /// hold a word that can't be claimed, so the pot rolls over exactly as it does for any unowned
    /// word: no revert, no special case in the Jackpot or the keeper, and the chain moves on one
    /// entry. Releasing the word later is a root that includes it again.
    function test_Jackpot_rollsOverOnAWordHeldBackFromTheRoot() public {
        vm.warp(1755000000);
        _approveAll(bob);
        vm.prank(bob);
        letters.commitPack(MAX); // routes a jackpot share

        // Hold CRANE (today's answer) back: a root over the other three words only.
        bytes32 n23 = _hashPair(leaves[2], leaves[3]);
        words.setDictionaryRoot(_hashPair(leaves[1], n23));

        // It can't be claimed: its old proof no longer verifies, and the new tree has no leaf for it.
        _fundLower(alice, "CRANE");
        _approveAll(alice);
        vm.prank(alice);
        vm.expectRevert(Words.NotInDictionary.selector);
        words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);

        // A word still in the root claims with a proof from the new tree.
        _fundLower(bob, "MOTEL");
        bytes32[] memory motel = new bytes32[](1);
        motel[0] = n23;
        vm.prank(bob);
        words.claim("MOTEL", 0, _salt("MOTEL"), 0, motel, MAX);

        uint256 pot = feeRouter.jackpotBalance();
        assertGt(pot, 0, "a pot to roll");
        vm.prank(keeper);
        bool won = jackpot.resolve("CRANE", keccak256("salt1"), bytes32(0));
        assertFalse(won, "nobody can hold a held-back word");
        assertEq(feeRouter.jackpotBalance(), pot, "the pot rolls over whole");
        assertEq(answerChain.revealedDay(), 1, "the answer chain moved on one entry");

        // Released later: the root includes it again, and it claims as any word does.
        words.setDictionaryRoot(dictRoot);
        vm.prank(alice);
        uint256 tokenId = words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);
        assertEq(words.ownerOf(tokenId), alice);
    }

    /// Two days in a row on held-back words (decisions.md #97): each day rolls over whole, and the
    /// pots stack, with the next day's fees on top. No contract change: nobody can hold a word the
    /// root leaves out, and only a win takes from `jackpotBalance`.
    function test_Jackpot_rollsOverTwiceInARowOnHeldBackWords() public {
        vm.warp(1755000000);
        // A two-day schedule, CRANE then MOTEL (the fixture's head is one day long; setHead works
        // before the first reveal).
        bytes32 h2 = keccak256(abi.encode("MOTEL", keccak256("salt2"), bytes32(0)));
        answerChain.setHead(keccak256(abi.encode("CRANE", keccak256("salt1"), h2)));
        // Hold both back: a root over the other two words only.
        words.setDictionaryRoot(_hashPair(leaves[2], leaves[3]));

        _approveAll(bob);
        vm.prank(bob);
        letters.commitPack(MAX); // routes a jackpot share
        uint256 first = feeRouter.jackpotBalance();
        assertGt(first, 0, "a pot to roll");

        vm.prank(keeper);
        assertFalse(jackpot.resolve("CRANE", keccak256("salt1"), h2), "day one: nobody can hold it");
        assertEq(feeRouter.jackpotBalance(), first, "day one rolls over whole");

        vm.warp(block.timestamp + 1 days);
        _approveAll(alice);
        vm.prank(alice);
        letters.commitPack(MAX); // the next day's fees
        uint256 second = feeRouter.jackpotBalance();
        assertGt(second, first, "the next day's share adds to the rolled pot");

        vm.prank(keeper);
        assertFalse(jackpot.resolve("MOTEL", keccak256("salt2"), bytes32(0)), "day two: nobody can hold it either");
        assertEq(feeRouter.jackpotBalance(), second, "day two rolls over whole: the two days stack");
        assertEq(answerChain.revealedDay(), 2, "the schedule moved on two entries");
    }

    /// Salted leaves (decisions.md #108): the proof holds only with the leaf's own salt. A claim with
    /// any other salt, or none (zero), fails it like a word that isn't in the dictionary.
    function test_Claim_needsTheLeafsOwnSalt() public {
        _fundLower(alice, "CRANE");
        _approveAll(alice);
        vm.startPrank(alice);
        vm.expectRevert(Words.NotInDictionary.selector);
        words.claim("CRANE", 0, bytes32(0), 0, _proof(0), MAX);
        vm.expectRevert(Words.NotInDictionary.selector);
        words.claim("CRANE", 0, _salt("MOTEL"), 0, _proof(0), MAX); // another word's salt
        uint256 tokenId = words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);
        vm.stopPrank();
        assertEq(words.ownerOf(tokenId), alice, "its own salt claims it");
        assertEq(tokenId, uint256(keccak256(bytes("CRANE"))), "the token id is still the word's own hash");
    }

    function test_Jackpot_rollsOverWhenHungry() public {
        _approveAll(bob);
        vm.prank(bob);
        letters.commitPack(MAX);

        uint256 tokenId = _claimLower(alice, 0);
        vm.startPrank(alice);
        words.approve(address(staking), tokenId);
        staking.stake(tokenId);
        vm.stopPrank();

        vm.warp(block.timestamp + 4 days); // unfed past the hungry threshold
        assertTrue(staking.isHungry(tokenId), "hungry");

        uint256 pot = feeRouter.jackpotBalance();
        vm.prank(keeper);
        bool won = jackpot.resolve("CRANE", keccak256("salt1"), bytes32(0));
        assertFalse(won, "hungry word can't win");
        assertEq(feeRouter.jackpotBalance(), pot, "pot rolls over intact");
    }

    function test_Staking_freeSnackComesOnlyWithAVoucher() public {
        uint256 t1 = _claimLower(alice, 0); // CRANE
        uint256 t2 = _claimLower(alice, 1); // MOTEL
        _stake(alice, t1);
        _stake(alice, t2);
        _approveAll(alice);

        uint256 supply0 = word.totalSupply();
        vm.prank(alice);
        staking.feed(t1, MAX); // a plain feed always pays, even on the day's first feed
        assertEq(supply0 - word.totalSupply(), SNACK, "plain feed is paid + burned");

        _feedFree(alice, alice, alice, _ids(t2)); // the profile's free snack
        assertEq(supply0 - word.totalSupply(), SNACK, "the voucher's feed is free");

        _feedFree(alice, alice, alice, _ids(t1)); // a second voucher the same day: paid, no revert
        assertEq(supply0 - word.totalSupply(), 2 * SNACK, "one free snack a day per profile");

        vm.warp(block.timestamp + 1 days);
        _feedFree(alice, alice, alice, _ids(t1)); // new day → free again
        assertEq(supply0 - word.totalSupply(), 2 * SNACK, "the free snack resets the next day");
    }

    /// The fix (starl3xx: "only one wallet per profile should get a free anything"): two staking
    /// wallets in one profile share one free snack. Keyed per wallet, they took two a day.
    function test_Staking_twoStakingWalletsInOneProfileShareOneFreeSnack() public {
        address dave = makeAddr("dave"); // alice's second wallet: same profile, named by alice
        uint256 t1 = _claimLower(alice, 0);
        uint256 t2 = _claimLower(alice, 1);
        _stake(alice, t1);
        vm.prank(alice);
        words.transferFrom(alice, dave, t2);
        _stake(dave, t2);
        word.mint(dave, 1e30);
        _approveAll(alice);
        _approveAll(dave);

        uint256 supply0 = word.totalSupply();
        _feedFree(alice, alice, alice, _ids(t1));
        _feedFree(dave, dave, alice, _ids(t2)); // dave's voucher names the same profile
        assertEq(supply0 - word.totalSupply(), SNACK, "one free snack between the profile's wallets");
        assertEq(staking.freeSnackDayPlusOne(alice), uint32(block.timestamp / 1 days) + 1, "the profile's snack is used");
        assertEq(staking.freeSnackDayPlusOne(dave), 0, "nothing is keyed on the second wallet");
    }

    function test_Staking_freeSnackVoucherChecks() public {
        uint256 t1 = _claimLower(alice, 0);
        uint256 t2 = _claimLower(bob, 1);
        _stake(alice, t1);
        _stake(bob, t2);
        _approveAll(alice);
        _approveAll(bob);
        uint256 dl = block.timestamp + 600;
        uint32 day = uint32(block.timestamp / 1 days);

        // A voucher for alice's Words can't feed bob's: the staker is named, and checked.
        bytes memory sig = _signSnack(bob, alice, alice, dl);
        vm.prank(bob);
        vm.expectRevert(Staking.WrongStaker.selector);
        staking.feedWithSnack(_ids(t2), alice, alice, dl, sig, MAX);
        // …and naming bob as the staker doesn't match what was signed.
        vm.prank(bob);
        vm.expectRevert(Staking.BadSignature.selector);
        staking.feedWithSnack(_ids(t2), bob, alice, dl, sig, MAX);

        // A voucher is the named caller's only: bob can't spend alice's.
        sig = _signSnack(alice, alice, alice, dl);
        vm.prank(bob);
        vm.expectRevert(Staking.BadSignature.selector);
        staking.feedWithSnack(_ids(t1), alice, alice, dl, sig, MAX);

        // A stranger with a voucher naming alice still can't feed alice's Word (not a caretaker).
        sig = _signSnack(bob, alice, alice, dl);
        vm.prank(bob);
        vm.expectRevert(Staking.NotStaker.selector);
        staking.feedWithSnack(_ids(t1), alice, alice, dl, sig, MAX);

        // Another key's signature, another profile than signed, an expired voucher, nothing to feed.
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(staking), block.chainid, keccak256("lexigotchi.staking.freeSnack"), alice, alice, alice, day, dl))
        );
        (uint8 v, bytes32 r, bytes32 ss) = vm.sign(0xBEEF, digest);
        vm.prank(alice);
        vm.expectRevert(Staking.BadSignature.selector);
        staking.feedWithSnack(_ids(t1), alice, alice, dl, abi.encodePacked(r, ss, v), MAX);
        sig = _signSnack(alice, alice, alice, dl);
        vm.prank(alice);
        vm.expectRevert(Staking.BadSignature.selector);
        staking.feedWithSnack(_ids(t1), alice, bob, dl, sig, MAX);
        vm.prank(alice);
        vm.expectRevert(Staking.NothingToFeed.selector);
        staking.feedWithSnack(new uint256[](0), alice, alice, dl, sig, MAX);

        // The voucher is good for the day it names only, even before its deadline.
        uint256 longDl = block.timestamp + 2 days;
        bytes memory todays = _signSnack(alice, alice, alice, longDl);
        vm.warp(block.timestamp + 1 days);
        vm.prank(alice);
        vm.expectRevert(Staking.BadSignature.selector);
        staking.feedWithSnack(_ids(t1), alice, alice, longDl, todays, MAX);
        vm.warp(longDl + 1);
        sig = _signSnack(alice, alice, alice, longDl);
        vm.prank(alice);
        vm.expectRevert(Staking.VoucherExpired.selector);
        staking.feedWithSnack(_ids(t1), alice, alice, longDl, sig, MAX);
    }

    function test_Staking_freeSnackEventAndToggle() public {
        uint256 t1 = _claimLower(alice, 0);
        _stake(alice, t1);
        _approveAll(alice);
        vm.expectEmit(true, true, false, true, address(staking));
        emit Staking.FreeSnackUsed(alice, t1, uint32(block.timestamp / 1 days));
        _feedFree(alice, alice, alice, _ids(t1));

        staking.setFreeDailySnack(false);
        vm.warp(block.timestamp + 1 days);
        uint256 supply0 = word.totalSupply();
        _feedFree(alice, alice, alice, _ids(t1)); // the toggle off: a voucher pays like any feed
        assertEq(supply0 - word.totalSupply(), SNACK, "no free snack while the toggle is off");
        assertEq(staking.freeSnackDayPlusOne(alice), uint32(block.timestamp / 1 days), "and none is spent");
    }

    function test_Staking_signerIsOwnerSetAndNeverZero() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        staking.setSigner(alice);
        vm.expectRevert(Staking.ZeroAddress.selector);
        staking.setSigner(address(0));
        staking.setSigner(bob);
        assertEq(staking.signer(), bob);
        vm.expectRevert(Staking.ZeroAddress.selector);
        new Staking(word, feeRouter, IWords(address(words)), SNACK, 1 days, 3 days, address(0), address(this));
    }

    function test_Staking_feedOnlyByStaker() public {
        uint256 t1 = _claimLower(alice, 0); // CRANE
        _approveAll(alice);
        vm.startPrank(alice);
        words.approve(address(staking), t1);
        staking.stake(t1);
        vm.stopPrank();

        // a non-staker cannot feed someone else's staked word (least authority)
        vm.prank(bob);
        vm.expectRevert(Staking.NotStaker.selector);
        staking.feed(t1, MAX);
    }

    function test_AnswerChain_badRevealReverts() public {
        // resolve advances the chain; a wrong word fails the hash-chain check and reverts
        vm.warp(1755000000); // past the once-per-day guard; the chain check is what must fire
        vm.prank(keeper);
        vm.expectRevert(AnswerChain.BadReveal.selector);
        jackpot.resolve("MOTEL", keccak256("salt1"), bytes32(0));
    }

    function test_Jackpot_oncePerUtcDay() public {
        // The cadence the game promises is the cadence the contract enforces: a second resolve in
        // the same UTC day reverts BEFORE touching the chain, and the guard stores the REAL UTC
        // day (block.timestamp / 1 days), not the chain's reveal ordinal.
        vm.warp(1755000000);
        vm.prank(keeper);
        jackpot.resolve("CRANE", keccak256("salt1"), bytes32(0));
        assertEq(jackpot.lastResolvedDay(), uint32(uint256(1755000000) / 1 days), "stores the real UTC day");

        // Same day again: the DAY guard fires first — before the chain is even consulted.
        vm.prank(keeper);
        vm.expectRevert(Jackpot.AlreadyResolvedToday.selector);
        jackpot.resolve("MOTEL", keccak256("salt2"), bytes32(0));

        // Next day the gate opens: the failure moves to the CHAIN check (this test chain is one
        // word deep, so the reveal itself rejects) — proving the day guard released.
        vm.warp(1755000000 + 1 days);
        vm.prank(keeper);
        vm.expectRevert(AnswerChain.BadReveal.selector);
        jackpot.resolve("MOTEL", keccak256("salt2"), bytes32(0));
    }

    function test_AnswerChain_setHeadLockedMidStream() public {
        bytes32 terminal = bytes32(0);
        bytes32 h2 = keccak256(abi.encode("MOTEL", keccak256("s2"), terminal));
        bytes32 h1 = keccak256(abi.encode("CRANE", keccak256("s1"), h2));
        AnswerChain ac = new AnswerChain(h1, address(this), address(this)); // keeper = this (reveal directly)

        ac.setHead(h1); // allowed before any reveal (initial setup)
        ac.reveal("CRANE", keccak256("s1"), h2); // day 1 → currentCommit = h2 (nonzero), mid-stream

        vm.expectRevert(AnswerChain.ChainLive.selector);
        ac.setHead(keccak256("evil")); // can't rewrite a live chain

        ac.reveal("MOTEL", keccak256("s2"), terminal); // day 2 → currentCommit = 0, exhausted
        ac.setHead(keccak256("rotated")); // rotation allowed once exhausted
    }

    // ---------------------------------------------------------------------------------------------
    // Prestige
    // ---------------------------------------------------------------------------------------------

    function test_Prestige_monotonic_failIsNoop() public {
        uint256 tokenId = _claimUpper(alice, 0); // CRANE, fully UPPERCASE
        _approveAll(alice);
        vm.startPrank(alice);
        words.approve(address(staking), tokenId);
        staking.stake(tokenId);
        vm.stopPrank();

        // fail → level unchanged, pity bumps
        vm.prank(alice);
        uint256 id0 = prestige.commitPrestige(tokenId, MAX);
        prestige.reveal(id0, false, _signPrestige(id0, tokenId, alice, false));
        assertEq(words.prestigeLevel(tokenId), 0, "still level 0 on fail");
        assertEq(prestige.prestigePity(tokenId), 1, "pity bumped");

        // success → level 1, pity reset
        vm.prank(alice);
        uint256 id1 = prestige.commitPrestige(tokenId, MAX);
        prestige.reveal(id1, true, _signPrestige(id1, tokenId, alice, true));
        assertEq(words.prestigeLevel(tokenId), 1, "level 1");
        assertEq(prestige.prestigePity(tokenId), 0, "pity reset");
    }

    function test_Prestige_requiresFullUppercase() public {
        uint256 tokenId = _claimLower(alice, 0);
        _approveAll(alice);
        vm.startPrank(alice);
        words.approve(address(staking), tokenId);
        staking.stake(tokenId);
        vm.expectRevert(Prestige.NotFullyRaised.selector);
        prestige.commitPrestige(tokenId, MAX);
        vm.stopPrank();
    }

    function test_Prestige_parallelCommitsCannotExceedMax() public {
        uint256 tokenId = _claimUpper(alice, 0);
        _approveAll(alice);
        vm.startPrank(alice);
        words.approve(address(staking), tokenId);
        staking.stake(tokenId);
        vm.stopPrank();

        // ascend to level 4 (maxLevel - 1) sequentially
        for (uint8 i = 0; i < 4; i++) {
            vm.prank(alice);
            uint256 id = prestige.commitPrestige(tokenId, MAX);
            prestige.reveal(id, true, _signPrestige(id, tokenId, alice, true));
        }
        assertEq(words.prestigeLevel(tokenId), 4, "at level 4");

        // a second attempt can't open while the first is unrevealed (the audit fix: no banking
        // signed successes at the capped odds), so parallel commits can't race past maxLevel either
        vm.prank(alice);
        uint256 a1 = prestige.commitPrestige(tokenId, MAX);
        vm.prank(alice);
        vm.expectRevert(Prestige.AttemptOpen.selector);
        prestige.commitPrestige(tokenId, MAX);
        prestige.reveal(a1, true, _signPrestige(a1, tokenId, alice, true));
        assertEq(words.prestigeLevel(tokenId), 5, "reached max: Holographic");
        vm.prank(alice);
        vm.expectRevert(Prestige.MaxLevel.selector);
        prestige.commitPrestige(tokenId, MAX);
    }

    /// The word ladder: an attempt from level L pays prestigeFee × (L + 1) plus the burned snack, and
    /// the commit records L so the signer draws at that stage's odds. A miss pays the same stage again.
    function test_Prestige_stageFeeClimbsAndCommitRecordsStage() public {
        uint256 tokenId = _claimUpper(alice, 0);
        _approveAll(alice);
        vm.startPrank(alice);
        words.approve(address(staking), tokenId);
        staking.stake(tokenId);
        vm.stopPrank();

        for (uint8 lvl = 0; lvl < 5; lvl++) {
            assertEq(prestige.stageFee(lvl), PRESTIGE_FEE * (uint256(lvl) + 1), "stage fee = base x stage");
            // a miss first: same stage, same price, pity up
            uint256 before = word.balanceOf(alice);
            vm.prank(alice);
            uint256 miss = prestige.commitPrestige(tokenId, MAX);
            assertEq(before - word.balanceOf(alice), prestige.stageFee(lvl) + SNACK, "paid the stage fee + snack");
            (,,,, uint8 recorded) = prestige.commits(miss);
            assertEq(recorded, lvl, "commit records the stage");
            prestige.reveal(miss, false, _signPrestige(miss, tokenId, alice, false));
            assertEq(words.prestigeLevel(tokenId), lvl, "a miss never moves the stage");

            before = word.balanceOf(alice);
            vm.prank(alice);
            uint256 hit = prestige.commitPrestige(tokenId, MAX);
            assertEq(before - word.balanceOf(alice), prestige.stageFee(lvl) + SNACK, "a retry pays the same stage");
            prestige.reveal(hit, true, _signPrestige(hit, tokenId, alice, true));
            assertEq(words.prestigeLevel(tokenId), lvl + 1, "a hit moves up one stage");
            assertEq(prestige.prestigePity(tokenId), 0, "pity resets on a hit");
        }
        vm.prank(alice);
        vm.expectRevert(Prestige.MaxLevel.selector);
        prestige.commitPrestige(tokenId, MAX); // Holographic is the top
    }

    function test_Prestige_unstakedRevealIsNoop() public {
        uint256 tokenId = _claimUpper(alice, 1);
        _approveAll(alice);
        vm.startPrank(alice);
        words.approve(address(staking), tokenId);
        staking.stake(tokenId);
        uint256 id = prestige.commitPrestige(tokenId, MAX);
        staking.unstake(tokenId); // unstake after paying the fee, before reveal
        vm.stopPrank();
        prestige.reveal(id, true, _signPrestige(id, tokenId, alice, true));
        assertEq(words.prestigeLevel(tokenId), 0, "an unstaked word never ascends");
    }

    // ---------------------------------------------------------------------------------------------
    // Claim fee by rarity (decisions.md #60, "gentle ladder"): leaf = (word, tier)
    // ---------------------------------------------------------------------------------------------

    // A tree built by the app's own library: OpenZeppelin's StandardMerkleTree of (word, tier, salt)
    // with leaf types ["string", "uint8", "bytes32"] (@openzeppelin/merkle-tree, as
    // lib/onchain/dictionaryTree builds the salted format, decisions.md #108), each salt this file's
    // `_salt`. If the contract's leaf ever stops matching the JS encoding, every proof below fails.
    bytes32 constant TIER_ROOT = 0xb475c9851b39afad20288e74633f74ab4d7ccf1eda37caabc52c2283a1d21330;

    function _tierWord(uint8 tier) internal pure returns (string memory) {
        if (tier == 0) return "AMBER";
        if (tier == 1) return "BRISK";
        if (tier == 2) return "CHAMP";
        if (tier == 3) return "DWELT";
        return "FJORD";
    }

    function _tierProof(uint8 tier) internal pure returns (bytes32[] memory p) {
        if (tier == 0) {
            p = new bytes32[](2);
            p[0] = 0x265a3e431c02f7903ae75f40955ddb1da9b9e5708b9724000abce49b662f808d;
            p[1] = 0x6f2083a7d58b4f536186c5a996c7d9b9fbe9efc6c854670d325791688011e02d;
        } else if (tier == 1) {
            p = new bytes32[](2);
            p[0] = 0x3969b42257ba5c4eaf8ebf00c5fbf2ce64230e2399982b45faae9d2613a35844;
            p[1] = 0x023b1c1c45a451fc99cddc81e8af8a748009e1e1285a6f9f177d07152d6268bb;
        } else if (tier == 2) {
            p = new bytes32[](3);
            p[0] = 0x0f389de382b67e1eadb8c508181f960d0b6d2f2bd0d9ef57453aa091dc5aef0f;
            p[1] = 0xa26478cff1f4cdb9d842997563433699d5b49947b422b89bbe6c14743d1df051;
            p[2] = 0x6f2083a7d58b4f536186c5a996c7d9b9fbe9efc6c854670d325791688011e02d;
        } else if (tier == 3) {
            p = new bytes32[](3);
            p[0] = 0x0577fd7c4f11d1ceb6cecc2665846420dc43400e0a120df1f0903cc823866bf8;
            p[1] = 0xa26478cff1f4cdb9d842997563433699d5b49947b422b89bbe6c14743d1df051;
            p[2] = 0x6f2083a7d58b4f536186c5a996c7d9b9fbe9efc6c854670d325791688011e02d;
        } else if (tier == 4) {
            p = new bytes32[](2);
            p[0] = 0x3049f94b8409e288812465a6494de1a672a4b09bc6f9d77ac344bba501f40fc7;
            p[1] = 0x023b1c1c45a451fc99cddc81e8af8a748009e1e1285a6f9f177d07152d6268bb;
        }
    }

    /// The ladder Deploy.s.sol passes (config/economy.json, from TIERS' claim multiples: not the
    /// earning weights, decisions.md #67).
    function _ladder() internal pure returns (uint32[5] memory m) {
        m = [uint32(10_000), 20_000, 30_000, 50_000, 80_000];
    }

    function _claimTier(address who, uint8 tier) internal returns (uint256 tokenId, uint256 paid) {
        string memory w = _tierWord(tier);
        _fundLower(who, w);
        _approveAll(who);
        uint256 before = word.balanceOf(who);
        vm.prank(who);
        tokenId = words.claim(w, tier, _salt(w), 0, _tierProof(tier), MAX);
        paid = before - word.balanceOf(who);
    }

    function test_ClaimFee_eachTierPaysItsMultiple() public {
        words.setDictionaryRoot(TIER_ROOT);
        uint32[5] memory m = _ladder();
        for (uint8 t = 0; t < 5; t++) {
            uint256 expected = (CLAIM * m[t]) / 10_000;
            assertEq(words.claimFee(t), expected, "claimFee(tier) = base x multiplier");
            string memory w = _tierWord(t);
            uint256 id = _tokenId(w);
            _fundLower(alice, w);
            _approveAll(alice);
            uint256 before = word.balanceOf(alice);
            vm.expectEmit(true, true, false, true, address(words));
            emit Words.Claimed(id, alice, w, 0);
            vm.expectEmit(true, true, false, true, address(words));
            emit Words.ClaimFeePaid(id, alice, t, expected);
            vm.prank(alice);
            assertEq(words.claim(w, t, _salt(w), 0, _tierProof(t), MAX), id, "tokenId is still keccak256(word)");
            assertEq(before - word.balanceOf(alice), expected, "paid the tier's fee, once");
        }
        // The ladder in whole bases: Common 1x, Uncommon 2x, Rare 3x, Legendary 5x, Mythic 8x.
        assertEq(words.claimFee(0), CLAIM);
        assertEq(words.claimFee(4), CLAIM * 8);
    }

    function test_ClaimFee_aWrongTierFailsTheProof() public {
        words.setDictionaryRoot(TIER_ROOT);
        _fundLower(alice, "DWELT"); // Legendary (3)
        _approveAll(alice);
        vm.startPrank(alice);
        // Understated, overstated: the leaf (DWELT, t) isn't in the tree for any t but 3.
        for (uint8 t = 0; t < 5; t++) {
            if (t == 3) continue;
            vm.expectRevert(Words.NotInDictionary.selector);
            words.claim("DWELT", t, _salt("DWELT"), 0, _tierProof(3), MAX);
        }
        // A tier outside the five is refused before the proof is read.
        vm.expectRevert(Words.BadTier.selector);
        words.claim("DWELT", 5, _salt("DWELT"), 0, _tierProof(3), MAX);
        // The gated overload checks the same proof.
        vm.expectRevert(Words.NotInDictionary.selector);
        words.claim("DWELT", 0, _salt("DWELT"), 0, _tierProof(3), block.timestamp, "", MAX);
        // The right tier claims.
        words.claim("DWELT", 3, _salt("DWELT"), 0, _tierProof(3), MAX);
        vm.stopPrank();
        assertEq(words.ownerOf(_tokenId("DWELT")), alice);
        vm.expectRevert(Words.BadTier.selector);
        words.claimFee(5);
    }

    function test_ClaimFee_multiplierAndBaseBothMoveTheFee() public {
        words.setDictionaryRoot(TIER_ROOT);
        vm.expectEmit(true, false, false, true, address(words));
        emit Words.TierMultiplierSet(2, 40_000);
        words.setTierMultiplier(2, 40_000); // Rare: 3x -> 4x
        assertEq(words.tierMultiplierBps(2), 40_000);
        assertEq(words.claimFee(2), CLAIM * 4);
        words.setClaimPrice(CLAIM * 3); // the base triples
        assertEq(words.claimFee(2), CLAIM * 12, "base x multiplier");
        assertEq(words.claimFee(0), CLAIM * 3, "Common pays the base");
        (, uint256 paid) = _claimTier(alice, 2);
        assertEq(paid, CLAIM * 12, "the claim pays what claimFee said");

        // Bounds: never below the base, never above 20x, never a sixth tier, owner only.
        vm.expectRevert(Words.BadMultiplier.selector);
        words.setTierMultiplier(1, 9_999);
        vm.expectRevert(Words.BadMultiplier.selector);
        words.setTierMultiplier(1, 200_001);
        vm.expectRevert(Words.BadTier.selector);
        words.setTierMultiplier(5, 20_000);
        words.setTierMultiplier(1, 200_000); // the cap itself is allowed
        words.setTierMultiplier(1, 10_000); // and so is 1x
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        words.setTierMultiplier(1, 20_000);
    }

    function test_ClaimFee_constructorRefusesABadLadder() public {
        uint32[5] memory m = _ladder();
        m[4] = 200_001;
        vm.expectRevert(Words.BadMultiplier.selector);
        new Words(word, feeRouter, ILetters(address(letters)), dictRoot, CLAIM, m, signer, address(this));
        m[4] = 80_000;
        m[0] = 0; // a free tier
        vm.expectRevert(Words.BadMultiplier.selector);
        new Words(word, feeRouter, ILetters(address(letters)), dictRoot, CLAIM, m, signer, address(this));
        // The deployed ladder, as set.
        for (uint8 t = 0; t < 5; t++) {
            assertEq(words.tierMultiplierBps(t), _ladder()[t]);
        }
    }

    function test_ClaimFee_repegScalesEveryTier() public {
        address pk = makeAddr("priceKeeper");
        words.setPriceKeeper(pk);
        words.setMaxMoveBps(2000); // the deploy's +/-20% clamp
        vm.warp(1755000000);
        uint256 next = (CLAIM * 11_000) / 10_000; // +10%, inside the default clamp
        vm.prank(pk);
        words.repegClaimPrice(next);
        assertEq(words.claimPrice(), next);
        uint32[5] memory m = _ladder();
        for (uint8 t = 0; t < 5; t++) {
            assertEq(words.claimFee(t), (next * m[t]) / 10_000, "one repeg moves every tier");
        }
        words.setDictionaryRoot(TIER_ROOT);
        (, uint256 paid) = _claimTier(alice, 4);
        assertEq(paid, next * 8, "a Mythic pays 8x the repegged base");
    }

    function test_ClaimFee_gatedClaimPaysTheTierFee() public {
        vm.warp(1755000000);
        words.setDictionaryRoot(TIER_ROOT);
        uint256 id = _tokenId("FJORD"); // Mythic (4)
        words.setGate(_ids(id), uint64(block.timestamp + 1 days));
        _fundLower(alice, "FJORD");
        _approveAll(alice);
        vm.prank(alice);
        vm.expectRevert(Words.VoucherRequired.selector);
        words.claim("FJORD", 4, _salt("FJORD"), 0, _tierProof(4), MAX);

        uint256 dl = block.timestamp + 1 hours;
        // The voucher is the gate's as it always was: (contract, chain, kind, caller, tokenId, deadline).
        bytes memory sig = _signClaim(alice, id, dl);
        uint256 before = word.balanceOf(alice);
        vm.expectEmit(true, true, false, true, address(words));
        emit Words.ClaimFeePaid(id, alice, 4, CLAIM * 8);
        vm.prank(alice);
        _claimV("FJORD", 4, 0, _tierProof(4), dl, sig);
        assertEq(before - word.balanceOf(alice), CLAIM * 8, "the gated claim pays the Mythic fee");
    }

    function test_ClaimFee_dissolveAndReclaimPaysTheTierAgain() public {
        words.setDictionaryRoot(TIER_ROOT);
        (uint256 id, uint256 first) = _claimTier(alice, 3);
        assertEq(first, CLAIM * 5);
        vm.prank(alice);
        words.dissolve(id, "DWELT");
        // Alice has her five letters back; claiming again pays the Legendary fee again.
        uint256 before = word.balanceOf(alice);
        vm.prank(alice);
        assertEq(words.claim("DWELT", 3, _salt("DWELT"), 0, _tierProof(3), MAX), id, "the same id");
        assertEq(before - word.balanceOf(alice), CLAIM * 5, "paid again, at the tier's fee");
    }

    function test_ClaimFee_splitIsUnchanged() public {
        words.setDictionaryRoot(TIER_ROOT);
        uint256 jp = feeRouter.jackpotBalance();
        uint256 pool = feeRouter.poolBalance();
        uint256 tr = word.balanceOf(treasury);
        uint256 supply = word.totalSupply();
        (, uint256 paid) = _claimTier(alice, 4);
        assertEq(paid, CLAIM * 8);
        assertEq(feeRouter.poolBalance() - pool, (paid * 7500) / 10000, "pool 75%");
        assertEq(feeRouter.jackpotBalance() - jp, (paid * 1000) / 10000, "jackpot 10%");
        assertEq(word.balanceOf(treasury) - tr, (paid * 500) / 10000, "treasury 5%");
        assertEq(supply - word.totalSupply(), (paid * 1000) / 10000, "burn 10%");
    }

    // ---------------------------------------------------------------------------------------------
    // Merkle epochs — yield + bounty (funding + solvency + double-claim guard)
    // ---------------------------------------------------------------------------------------------

    function test_Yield_merkleClaim_fundedFromPool() public {
        _approveAll(bob);
        vm.prank(bob);
        letters.commitPack(MAX); // grows the pool
        uint256 pool = feeRouter.poolBalance();
        uint256 amount = pool / 100; // a day pays at most 1% of the pool
        uint256 today = block.timestamp / 1 days;

        // a single-leaf "tree": root == leaf, empty proof
        uint256 tokenId = 777;
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(tokenId, alice, amount))));

        vm.prank(keeper);
        yield_.openEpoch(today, leaf, amount, 0);
        assertEq(feeRouter.poolBalance(), pool - amount, "pulled from pool");

        bytes32[] memory empty = new bytes32[](0);
        uint256 before = word.balanceOf(alice);
        yield_.claim(today, tokenId, alice, amount, empty);
        assertEq(word.balanceOf(alice) - before, amount, "alice received yield");

        // double claim reverts
        vm.expectRevert(MerkleEpochs.AlreadyClaimed.selector);
        yield_.claim(today, tokenId, alice, amount, empty);
    }

    function test_Bounty_openEpochCannotExceedBucket() public {
        // bounty bucket is empty (carve is 0 by default) → opening any positive epoch underfunds
        vm.warp(14 days); // week 2 (days 14 to 20): week 1 may open
        vm.prank(keeper);
        vm.expectRevert(MerkleEpochs.Underfunded.selector);
        bounty.openEpoch(1, bytes32(uint256(1)), 1e18, 0);
    }

    // A keeper key opens an epoch's SPLIT, never its size or its timing (decisions.md #95).

    function test_Yield_aDayOpensOnlyTodayAndAtMostOnePercent() public {
        _approveAll(bob);
        vm.prank(bob);
        letters.commitPack(MAX); // grows the pool
        uint256 pool = feeRouter.poolBalance();
        vm.warp(30 days + 5 minutes); // 00:05 UTC on day 30
        uint256 today = block.timestamp / 1 days;
        bytes32 root = bytes32(uint256(1));

        vm.startPrank(keeper);
        // Not tomorrow, not yesterday.
        vm.expectRevert(YieldDistributor.NotToday.selector);
        yield_.openEpoch(today + 1, root, pool / 100, 0);
        vm.expectRevert(YieldDistributor.NotToday.selector);
        yield_.openEpoch(today - 1, root, pool / 100, 0);
        // Not a cent over 1%: the whole pool, half of it, or 1% and one wei.
        vm.expectRevert(YieldDistributor.OverDailyCap.selector);
        yield_.openEpoch(today, root, pool, 0);
        vm.expectRevert(YieldDistributor.OverDailyCap.selector);
        yield_.openEpoch(today, root, pool / 2, 0);
        vm.expectRevert(YieldDistributor.OverDailyCap.selector);
        yield_.openEpoch(today, root, pool / 100 + 1, 0);
        // Exactly 1% opens, once.
        yield_.openEpoch(today, root, pool / 100, 0);
        vm.expectRevert(MerkleEpochs.EpochExists.selector);
        yield_.openEpoch(today, root, 1, 0);
        vm.stopPrank();
        assertEq(feeRouter.poolBalance(), pool - pool / 100, "the pool keeps 99%");
    }

    function test_Bounty_onlyTheWeekThatJustEnded() public {
        feeRouter.setBountyCarveBps(1500);
        _approveAll(alice);
        vm.prank(alice);
        letters.commitPack(MAX); // funds the bounty bucket
        uint256 bucket = feeRouter.bountyBalance();
        assertGt(bucket, 0);

        bytes32 root = bytes32(uint256(1));
        vm.startPrank(keeper);
        // In week 0 there is no ended week to settle.
        vm.expectRevert(Bounty.NotLastWeek.selector);
        bounty.openEpoch(0, root, bucket, 0);

        vm.warp(21 days + 5 minutes); // the first day of week 3 (a Thursday, 00:05 UTC)
        // Not this week, not an older one.
        vm.expectRevert(Bounty.NotLastWeek.selector);
        bounty.openEpoch(3, root, bucket, 0);
        vm.expectRevert(Bounty.NotLastWeek.selector);
        bounty.openEpoch(1, root, bucket, 0);
        // Week 2 opens, for the whole bucket, once.
        bounty.openEpoch(2, root, bucket, 0);
        vm.expectRevert(MerkleEpochs.EpochExists.selector);
        bounty.openEpoch(2, root, 0, 0);
        vm.stopPrank();
        assertEq(feeRouter.bountyBalance(), 0);
    }

    function test_BountyCarve_divertsPoolShare() public {
        feeRouter.setBountyCarveBps(1500); // 15%
        _approveAll(alice);
        vm.prank(alice);
        letters.commitPack(MAX);

        uint256 grossPool = (PACK * 7500) / 10000;
        uint256 carve = (grossPool * 1500) / 10000;
        assertEq(feeRouter.bountyBalance(), carve, "carve to bounty");
        assertEq(feeRouter.poolBalance(), grossPool - carve, "pool reduced by carve");
    }

    function test_RecoverUnclaimed_gatedByClaimWindow() public {
        _approveAll(bob);
        vm.prank(bob);
        letters.commitPack(MAX); // grow the pool
        uint256 amount = feeRouter.poolBalance() / 100;
        uint256 tokenId = 555;
        uint256 today = block.timestamp / 1 days;
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(tokenId, alice, amount))));
        vm.prank(keeper);
        yield_.openEpoch(today, leaf, amount, 0);

        // shrinking the global window can't retroactively unlock a live epoch (it's snapshotted at open)
        yield_.setClaimWindow(0);

        // the owner cannot pull funds out of a LIVE epoch (players may still hold valid proofs)
        vm.expectRevert(MerkleEpochs.ClaimWindowOpen.selector);
        yield_.recoverUnclaimed(today, treasury);

        // …only after the claim window elapses
        vm.warp(block.timestamp + 91 days);
        uint256 before = word.balanceOf(treasury);
        yield_.recoverUnclaimed(today, treasury);
        assertEq(word.balanceOf(treasury) - before, amount, "remainder swept after window");
    }

    // ---------------------------------------------------------------------------------------------
    // helpers
    // ---------------------------------------------------------------------------------------------

    /// @dev Mirrors Deploy.s.sol: every paid action 75 / 10 / 10 / 5 (decisions.md #19), snacks burned.
    function _setSplits() internal {
        FeeRouter.Split memory paid = FeeRouter.Split(7500, 1000, 1000, 500);
        feeRouter.setSplit(FeeSource.PACK_MINT, paid);
        feeRouter.setSplit(FeeSource.DAILY_MINT, paid);
        feeRouter.setSplit(FeeSource.ROLL, paid);
        feeRouter.setSplit(FeeSource.CLAIM, paid);
        feeRouter.setSplit(FeeSource.SNACK, FeeRouter.Split(0, 0, 10000, 0));
        feeRouter.setSplit(FeeSource.PRESTIGE, paid);
        feeRouter.setSplit(FeeSource.ROYALTY, FeeRouter.Split(10000, 0, 0, 0)); // Market sale fee → pool
        feeRouter.setSplit(FeeSource.SHOP, FeeRouter.Split(10000, 0, 0, 0)); // Shop buyback → pool
        feeRouter.setSplit(FeeSource.FORGE, paid); // Forge fee → standard paid split
    }

    function _approveAll(address who) internal {
        vm.startPrank(who);
        word.approve(address(letters), type(uint256).max);
        word.approve(address(words), type(uint256).max);
        word.approve(address(rolls), type(uint256).max);
        word.approve(address(staking), type(uint256).max);
        word.approve(address(prestige), type(uint256).max);
        letters.setApprovalForAll(address(words), true);
        vm.stopPrank();
    }

    function _fundLower(address who, string memory w) internal {
        bytes memory b = bytes(w);
        for (uint256 k = 0; k < b.length; k++) {
            letters.mintLower(who, uint8(uint8(b[k]) - 65), 1);
        }
    }

    function _fundUpper(address who, string memory w) internal {
        bytes memory b = bytes(w);
        for (uint256 k = 0; k < b.length; k++) {
            letters.mintUpper(who, uint8(uint8(b[k]) - 65), 1);
        }
    }

    function _claimLower(address who, uint256 wordIndex) internal returns (uint256 tokenId) {
        _fundLower(who, WORDS_[wordIndex]);
        _approveAll(who);
        vm.prank(who);
        tokenId = words.claim(WORDS_[wordIndex], 0, _salt(WORDS_[wordIndex]), 0, _proof(wordIndex), MAX);
    }

    function _claimUpper(address who, uint256 wordIndex) internal returns (uint256 tokenId) {
        _fundUpper(who, WORDS_[wordIndex]);
        _approveAll(who);
        vm.prank(who);
        tokenId = words.claim(WORDS_[wordIndex], 0, _salt(WORDS_[wordIndex]), 0x1F, _proof(wordIndex), MAX);
    }

    // --- Merkle (4 leaves, sorted-pair, matching OZ MerkleProof) ---

    function _buildTree() internal {
        for (uint256 i = 0; i < 4; i++) {
            // Leaf = (word, tier, salt): the four fixture words are all Common (tier 0), so every
            // claim in the older tests pays the base fee exactly as before (decisions.md #60), and
            // each has the test's own salt (decisions.md #108; the real ones are the backend's HMAC).
            leaves[i] = keccak256(bytes.concat(keccak256(abi.encode(WORDS_[i], uint8(0), _salt(WORDS_[i])))));
        }
        bytes32 n01 = _hashPair(leaves[0], leaves[1]);
        bytes32 n23 = _hashPair(leaves[2], leaves[3]);
        dictRoot = _hashPair(n01, n23);
    }

    function _proof(uint256 i) internal view returns (bytes32[] memory p) {
        p = new bytes32[](2);
        if (i == 0) {
            p[0] = leaves[1];
            p[1] = _hashPair(leaves[2], leaves[3]);
        } else if (i == 1) {
            p[0] = leaves[0];
            p[1] = _hashPair(leaves[2], leaves[3]);
        } else if (i == 2) {
            p[0] = leaves[3];
            p[1] = _hashPair(leaves[0], leaves[1]);
        } else {
            p[0] = leaves[2];
            p[1] = _hashPair(leaves[0], leaves[1]);
        }
    }

    /// A claim with a voucher, the word's salt filled in (decisions.md #108). One helper, so the
    /// seven-argument call doesn't run a test function out of stack. Its one external call is the
    /// claim, so a `vm.prank` or `vm.expectRevert` before it applies to the claim.
    function _claimV(string memory w, uint8 tier, uint8 mask, bytes32[] memory proof, uint256 dl, bytes memory sig)
        internal
        returns (uint256)
    {
        return words.claim(w, tier, _salt(w), mask, proof, dl, sig, MAX);
    }

    /// A word's salt in these tests (decisions.md #108): any fixed value per word will do here. The
    /// real salts are an HMAC under the backend's secret (src/lib/onchain/dictionarySalt.ts).
    function _salt(string memory w) internal pure returns (bytes32) {
        return keccak256(abi.encode("lexigotchi-test-salt", w));
    }

    function _hashPair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a < b ? keccak256(abi.encode(a, b)) : keccak256(abi.encode(b, a));
    }

    // ---------------------------------------------------------------------------------------------
    // RepegKeeper — clamped onlyPriceKeeper auto-repeg (no multisig in the loop)
    // ---------------------------------------------------------------------------------------------

    function test_Repeg_clampBandAndKeeperAccess() public {
        rolls.setMaxMoveBps(2000); // ±20%
        rolls.setPriceKeeper(priceKeeperHot);
        uint256 p0 = rolls.rollPrice();

        // the owner is NOT the price keeper — owner uses the unclamped setter, never repeg
        vm.expectRevert(RepegKeeper.NotPriceKeeper.selector);
        rolls.repegRollPrice(p0 + 1);

        // +20% is in band and applies verbatim
        uint256 up = p0 + (p0 * 2000) / 10000;
        vm.prank(priceKeeperHot);
        rolls.repegRollPrice(up);
        assertEq(rolls.rollPrice(), up, "repegged within band");

        // subsequent repegs must respect the per-contract cooldown
        vm.warp(block.timestamp + 5 minutes);

        // a move past the band reverts, in both directions
        vm.prank(priceKeeperHot);
        vm.expectRevert(RepegKeeper.RepegTooLarge.selector);
        rolls.repegRollPrice(up + (up * 2000) / 10000 + 1);
        vm.prank(priceKeeperHot);
        vm.expectRevert(RepegKeeper.RepegTooLarge.selector);
        rolls.repegRollPrice(up - (up * 2000) / 10000 - 1);

        // an unchanged value is a silent no-op
        vm.prank(priceKeeperHot);
        rolls.repegRollPrice(up);
        assertEq(rolls.rollPrice(), up, "unchanged no-op");
    }

    function test_Repeg_disabledByDefaultAndOwnerOnlyConfig() public {
        // priceKeeper defaults to address(0) → repeg is disabled until the owner wires it
        uint256 target = rolls.rollPrice() + 1; // hoist the view call out of the pranked/expectRevert call
        vm.prank(priceKeeperHot);
        vm.expectRevert(RepegKeeper.NotPriceKeeper.selector);
        rolls.repegRollPrice(target);

        // setPriceKeeper / setMaxMoveBps are owner-only — the keeper can't widen its band or re-point
        vm.prank(priceKeeperHot);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, priceKeeperHot));
        rolls.setMaxMoveBps(9000);
        vm.prank(priceKeeperHot);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, priceKeeperHot));
        rolls.setPriceKeeper(alice);
    }

    function test_Repeg_zeroGuardProtectsFreeDaily() public {
        letters.setMaxMoveBps(2000);
        letters.setPriceKeeper(priceKeeperHot);
        // the owner sets the daily FREE (dailyPrice == 0); the keeper can never move it off zero
        letters.setPrices(letters.packPrice(), 0);
        assertEq(letters.dailyPrice(), 0, "daily free");

        uint256 pack0 = letters.packPrice();
        vm.prank(priceKeeperHot);
        vm.expectRevert(RepegKeeper.RepegTooLarge.selector);
        letters.repegPrices(pack0, 1); // trying to start charging for the free daily

        // pack repegs within band; the unchanged (zero) daily leg is skipped
        uint256 pack1 = pack0 + (pack0 * 1000) / 10000; // +10%
        vm.prank(priceKeeperHot);
        letters.repegPrices(pack1, 0);
        assertEq(letters.packPrice(), pack1, "pack repegged");
        assertEq(letters.dailyPrice(), 0, "daily stays free");

        // (respect the cooldown before the next repeg) the keeper also cannot zero a live price
        vm.warp(block.timestamp + 5 minutes);
        vm.prank(priceKeeperHot);
        vm.expectRevert(RepegKeeper.RepegTooLarge.selector);
        letters.repegPrices(0, 0);
    }

    function test_Repeg_stakingAndPrestigeTouchPriceOnly() public {
        // Staking: snack price moves, hunger thresholds are preserved
        staking.setMaxMoveBps(2000);
        staking.setPriceKeeper(priceKeeperHot);
        uint64 peck = staking.peckishAfter();
        uint64 hun = staking.hungryAfter();
        uint256 s0 = staking.snackPrice();
        vm.prank(priceKeeperHot);
        staking.repegSnackPrice(s0 + (s0 * 1000) / 10000);
        assertGt(staking.snackPrice(), s0, "snack repegged");
        assertEq(staking.peckishAfter(), peck, "peckish threshold preserved");
        assertEq(staking.hungryAfter(), hun, "hungry threshold preserved");

        // Prestige: fees move, maxLevel is preserved
        prestige.setMaxMoveBps(2000);
        prestige.setPriceKeeper(priceKeeperHot);
        uint8 ml = prestige.maxLevel();
        uint256 f0 = prestige.prestigeFee();
        uint256 sc0 = prestige.snackCost();
        vm.prank(priceKeeperHot);
        prestige.repegFees(f0 + (f0 * 1000) / 10000, sc0 + (sc0 * 1000) / 10000);
        assertEq(prestige.maxLevel(), ml, "maxLevel preserved");
        assertGt(prestige.prestigeFee(), f0, "fee repegged");
        assertGt(prestige.snackCost(), sc0, "snack cost repegged");
    }

    function test_Repeg_cooldownBlocksAtomicLoop() public {
        rolls.setMaxMoveBps(2000);
        rolls.setPriceKeeper(priceKeeperHot);
        uint256 p0 = rolls.rollPrice();
        uint256 up = p0 + (p0 * 2000) / 10000;

        vm.prank(priceKeeperHot);
        rolls.repegRollPrice(up); // first repeg succeeds

        // a second repeg in the SAME block/window reverts — can't loop the clamp to compound a move
        uint256 up2 = up + (up * 2000) / 10000;
        vm.prank(priceKeeperHot);
        vm.expectRevert(RepegKeeper.RepegTooSoon.selector);
        rolls.repegRollPrice(up2);

        // after the cooldown elapses, the next repeg works, inside the day's band (decisions.md #116):
        // 1.2 x 1.2 = 1.44 would pass the clamp but not the band, so the second step stops at 1.25
        vm.warp(block.timestamp + 5 minutes);
        uint256 top = p0 + (p0 * 2500) / 10000;
        vm.prank(priceKeeperHot);
        vm.expectRevert(RepegKeeper.RepegPastDayCap.selector);
        rolls.repegRollPrice(up2);
        vm.prank(priceKeeperHot);
        rolls.repegRollPrice(top);
        assertEq(rolls.rollPrice(), top, "repeg after cooldown, to the band's edge");
    }

    function test_Repeg_maxMoveBpsCapped() public {
        // a band > 100% is rejected; exactly 100% is the ceiling
        vm.expectRevert(RepegKeeper.BadMaxMoveBps.selector);
        rolls.setMaxMoveBps(10001);
        rolls.setMaxMoveBps(10000);
        assertEq(rolls.maxMoveBps(), 10000, "max band set");
    }

    function test_FreeDaily_voucherIsDayScoped() public {
        uint256 fid = 6500;
        uint256 deadline = block.timestamp + 3 days; // deliberately long deadline
        bytes memory sig = _signFreeDaily(alice, fid, deadline); // signed for today's UTC day

        vm.prank(alice);
        letters.commitDailyFree(fid, deadline, sig); // valid today

        // next UTC day: dailyUsed resets, but the day is bound into the digest, so the SAME signature
        // no longer verifies — the cross-day replay is closed.
        vm.warp(block.timestamp + 1 days);
        vm.prank(alice);
        vm.expectRevert(Letters.BadSignature.selector);
        letters.commitDailyFree(fid, deadline, sig);
    }

    // --- signatures ---

    // ---------------------------------------------------------------------------------------------
    // decisions.md #116: the most a caller pays, the keeper's daily band, a re-claimed word's rolls
    // ---------------------------------------------------------------------------------------------

    function test_Caps_rollsRefuseAPriceAboveTheShownOne() public {
        uint256 tokenId = _claimLower(alice, 0); // CRANE, lowercase (approvals inside)
        _fundLower(alice, "AB"); // two loose letters: a and b
        bytes memory refused = abi.encodeWithSelector(FeeCollector.PriceAboveMax.selector, ROLL + 1, ROLL);
        rolls.setRollPrice(ROLL + 1); // moved up after alice read ROLL
        uint8[] memory loose = new uint8[](2);
        loose[0] = 0;
        loose[1] = 1;
        uint8[] memory pos = new uint8[](2);
        pos[0] = 0;
        pos[1] = 1;

        vm.startPrank(alice);
        vm.expectRevert(refused);
        rolls.commitLooseRoll(0, ROLL);
        vm.expectRevert(refused);
        rolls.commitLooseRolls(loose, ROLL);
        vm.expectRevert(refused);
        rolls.commitWordRoll(tokenId, 0, ROLL);
        vm.expectRevert(refused);
        rolls.commitWordRolls(tokenId, pos, ROLL);

        // the price shown is charged, per letter
        uint256 bal = word.balanceOf(alice);
        rolls.commitLooseRolls(loose, ROLL + 1);
        assertEq(bal - word.balanceOf(alice), 2 * (ROLL + 1), "the shown price, per letter");
        vm.stopPrank();

        // a lower price than the one shown is charged as it is
        rolls.setRollPrice(ROLL - 1);
        bal = word.balanceOf(alice);
        vm.prank(alice);
        rolls.commitWordRolls(tokenId, pos, ROLL);
        assertEq(bal - word.balanceOf(alice), 2 * (ROLL - 1), "a lower price, as it is");
    }

    function test_Caps_everyOtherPaidActionRefusesAPriceAboveTheShownOne() public {
        vm.warp(1755000000);
        _approveAll(alice);
        bytes4 sel = FeeCollector.PriceAboveMax.selector;

        // a pack, and the paid daily (the refused daily leaves the day unused)
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(sel, PACK, PACK - 1));
        letters.commitPack(PACK - 1);
        vm.prank(alice);
        letters.commitPack(PACK);
        uint256 fid = 6500;
        uint256 dl = block.timestamp + 1 hours;
        bytes memory dsig = _signDaily(alice, fid, dl);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(sel, DAILY, DAILY - 1));
        letters.commitDaily(fid, dl, dsig, DAILY - 1);
        vm.prank(alice);
        letters.commitDaily(fid, dl, dsig, DAILY);

        // a claim: the TIER's fee is what the cap is held to
        _fundUpper(alice, "CRANE");
        uint256 fee = words.claimFee(0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(sel, fee, fee - 1));
        words.claim("CRANE", 0, _salt("CRANE"), 0x1F, _proof(0), fee - 1);
        vm.prank(alice);
        uint256 tokenId = words.claim("CRANE", 0, _salt("CRANE"), 0x1F, _proof(0), fee);

        // waking: one word, several, and the call that carries the day's free snack
        _stake(alice, tokenId);
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(sel, SNACK, SNACK - 1));
        staking.feed(tokenId, SNACK - 1);
        vm.expectRevert(abi.encodeWithSelector(sel, SNACK, SNACK - 1));
        staking.feedMany(_ids(tokenId), SNACK - 1);
        staking.feed(tokenId, SNACK);
        vm.stopPrank();
        bytes memory ssig = _signSnack(alice, alice, alice, dl);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(sel, SNACK, SNACK - 1));
        staking.feedWithSnack(_ids(tokenId), alice, alice, dl, ssig, SNACK - 1);

        // ascension: the stage's fee and the snack, held to the cap together
        uint256 total = prestige.stageFee(0) + prestige.snackCost();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(sel, total, total - 1));
        prestige.commitPrestige(tokenId, total - 1);
        vm.prank(alice);
        prestige.commitPrestige(tokenId, total);
    }

    function test_RepegDay_holdsForADayThenOpensAgain() public {
        vm.warp(1755000000);
        rolls.setMaxMoveBps(2000);
        rolls.setPriceKeeper(priceKeeperHot);
        uint256 p0 = rolls.rollPrice();

        vm.prank(priceKeeperHot);
        rolls.repegRollPrice((p0 * 8000) / 10000);
        (uint256 ref, uint64 since) = rolls.repegDay("rollPrice");
        assertEq(ref, p0, "the window starts at the price the first move left");
        assertEq(since, uint64(block.timestamp));

        // down to 75% of where the day began, and not a wei further
        vm.warp(block.timestamp + 5 minutes);
        vm.prank(priceKeeperHot);
        vm.expectRevert(RepegKeeper.RepegPastDayCap.selector);
        rolls.repegRollPrice((p0 * 7500) / 10000 - 1);
        vm.prank(priceKeeperHot);
        rolls.repegRollPrice((p0 * 7500) / 10000);

        // the last second of the day still holds the band
        vm.warp(uint256(since) + 1 days - 1);
        vm.prank(priceKeeperHot);
        vm.expectRevert(RepegKeeper.RepegPastDayCap.selector);
        rolls.repegRollPrice((p0 * 7000) / 10000);

        // a day on, the next move opens a new window at the price it leaves
        vm.warp(uint256(since) + 1 days);
        uint256 p1 = rolls.rollPrice();
        vm.prank(priceKeeperHot);
        rolls.repegRollPrice((p1 * 8000) / 10000);
        (ref, since) = rolls.repegDay("rollPrice");
        assertEq(ref, p1, "the new window starts at the price the move left");
        assertEq(since, uint64(block.timestamp));
    }

    function test_RepegDay_eachPriceHasItsOwnWindow() public {
        letters.setMaxMoveBps(2000);
        letters.setPriceKeeper(priceKeeperHot);
        vm.prank(priceKeeperHot);
        letters.repegPrices((PACK * 12000) / 10000, DAILY); // only the pack moves
        (uint256 refPack,) = letters.repegDay("packPrice");
        (uint256 refDaily, uint64 sinceDaily) = letters.repegDay("dailyPrice");
        assertEq(refPack, PACK);
        assertEq(refDaily, 0, "an unmoved price opens no window");
        assertEq(sinceDaily, 0);
    }

    function test_RepegDay_everyOwnerSetterClearsItsWindow() public {
        uint64 s;
        rolls.setMaxMoveBps(2000);
        rolls.setPriceKeeper(priceKeeperHot);
        vm.prank(priceKeeperHot);
        rolls.repegRollPrice((ROLL * 11000) / 10000);
        rolls.setRollPrice(ROLL);
        (, s) = rolls.repegDay("rollPrice");
        assertEq(s, 0, "Rolls");
        // the same price set again leaves a running window alone
        vm.warp(block.timestamp + 5 minutes);
        vm.prank(priceKeeperHot);
        rolls.repegRollPrice((ROLL * 11000) / 10000);
        rolls.setRollPrice((ROLL * 11000) / 10000);
        (, s) = rolls.repegDay("rollPrice");
        assertGt(s, 0, "unchanged: the window stays");

        letters.setMaxMoveBps(2000);
        letters.setPriceKeeper(priceKeeperHot);
        vm.prank(priceKeeperHot);
        letters.repegPrices((PACK * 11000) / 10000, (DAILY * 11000) / 10000);
        letters.setPrices(PACK, DAILY);
        (, s) = letters.repegDay("packPrice");
        assertEq(s, 0, "Letters pack");
        (, s) = letters.repegDay("dailyPrice");
        assertEq(s, 0, "Letters daily");

        words.setMaxMoveBps(2000);
        words.setPriceKeeper(priceKeeperHot);
        vm.prank(priceKeeperHot);
        words.repegClaimPrice((CLAIM * 11000) / 10000);
        words.setClaimPrice(CLAIM);
        (, s) = words.repegDay("claimPrice");
        assertEq(s, 0, "Words");

        staking.setMaxMoveBps(2000);
        staking.setPriceKeeper(priceKeeperHot);
        vm.prank(priceKeeperHot);
        staking.repegSnackPrice((SNACK * 11000) / 10000);
        staking.setCareParams(staking.peckishAfter(), staking.hungryAfter(), SNACK);
        (, s) = staking.repegDay("snackPrice");
        assertEq(s, 0, "Staking");

        prestige.setMaxMoveBps(2000);
        prestige.setPriceKeeper(priceKeeperHot);
        vm.prank(priceKeeperHot);
        prestige.repegFees((PRESTIGE_FEE * 11000) / 10000, (SNACK * 11000) / 10000);
        prestige.setParams(prestige.maxLevel(), PRESTIGE_FEE, SNACK);
        (, s) = prestige.repegDay("prestigeFee");
        assertEq(s, 0, "Prestige fee");
        (, s) = prestige.repegDay("snackCost");
        assertEq(s, 0, "Prestige snack");
    }

    function test_WordRoll_aSuccessForADissolvedWordNeverRaisesItsNextClaim() public {
        vm.warp(1755000000);
        uint256 tokenId = _claimLower(alice, 0); // CRANE
        vm.prank(alice);
        uint256 id = rolls.commitWordRoll(tokenId, 0, ROLL); // C, left open
        vm.prank(alice);
        words.dissolve(tokenId, "CRANE");
        vm.warp(block.timestamp + 1);
        _claimLower(bob, 0); // bob claims CRANE: a new Word under the same token id

        uint32 pityBefore = rolls.pityOf(alice, 2);
        vm.expectEmit(true, true, false, true, address(rolls));
        emit Rolls.RollFailed(id, alice, 2, pityBefore);
        rolls.reveal(id, true, _signRoll(id, alice, 2, true));
        (, bool up) = words.escrowLetter(tokenId, 0);
        assertFalse(up, "bob's C stays lowercase");
        assertFalse(rolls.hasOpenRoll(alice, 2), "the roll is finished");
        assertEq(rolls.pityOf(alice, 2), pityBefore, "a stale success leaves pity alone");
    }

    function test_WordRoll_aReclaimInTheSameSecondSharesTheClaimTime() public {
        // Accepted (decisions.md #116): the check compares `Words.claimedAt`, a timestamp, so a dissolve
        // and a new claim in the same second as the commit read as the same claim. It takes all three in
        // one block; this pins that the comparison is exactly that, and no wider.
        vm.warp(1755000000);
        uint256 tokenId = _claimLower(alice, 0);
        vm.prank(alice);
        uint256 id = rolls.commitWordRoll(tokenId, 0, ROLL);
        vm.prank(alice);
        words.dissolve(tokenId, "CRANE");
        _claimLower(bob, 0); // the same second
        rolls.reveal(id, true, _signRoll(id, alice, 2, true));
        (, bool up) = words.escrowLetter(tokenId, 0);
        assertTrue(up, "the same second: the success applies");
    }

    function test_WordRoll_commitsKeepsItsSevenValues() public {
        uint256 tokenId = _claimLower(alice, 0);
        vm.prank(alice);
        uint256 id = rolls.commitWordRoll(tokenId, 1, ROLL);
        (bool ok, bytes memory ret) = address(rolls).staticcall(abi.encodeWithSignature("commits(uint256)", id));
        assertTrue(ok);
        assertEq(ret.length, 7 * 32, "the app and the relayer decode seven values");
        (address o, uint8 li, uint8 kind, uint8 p, bool revealed, uint32 pity, uint256 tid) = rolls.commits(id);
        assertEq(o, alice);
        assertEq(li, 17); // R
        assertEq(kind, 1);
        assertEq(p, 1);
        assertFalse(revealed);
        assertEq(pity, 0);
        assertEq(tid, tokenId);
    }

    function _signPack(uint256 id, address buyer, uint8[] memory letterIndexes) internal view returns (bytes memory) {
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(letters), block.chainid, id, buyer, letterIndexes))
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(SIGNER_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    function _tokenId(string memory w) internal pure returns (uint256) {
        return uint256(keccak256(bytes(w)));
    }

    /// The claim signer's voucher for `who` to claim the gated word `tokenId` (Words.claim).
    function _signClaim(address who, uint256 tokenId, uint256 deadline) internal view returns (bytes memory) {
        return _signClaimAs(SIGNER_PK, address(words), who, tokenId, deadline);
    }

    function _signClaimAs(uint256 pk, address wordsAddr, address who, uint256 tokenId, uint256 deadline)
        internal
        view
        returns (bytes memory)
    {
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(wordsAddr, block.chainid, keccak256("lexigotchi.words.gatedClaim"), who, tokenId, deadline))
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _signSnack(address caller, address staker, address profile, uint256 deadline)
        internal
        view
        returns (bytes memory)
    {
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(
                abi.encode(
                    address(staking),
                    block.chainid,
                    keccak256("lexigotchi.staking.freeSnack"),
                    caller,
                    staker,
                    profile,
                    uint32(block.timestamp / 1 days),
                    deadline
                )
            )
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(SIGNER_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    /// `caller` feeds `ids` with a fresh voucher for `staker`'s profile `profile`.
    function _feedFree(address caller, address staker, address profile, uint256[] memory ids) internal {
        uint256 dl = block.timestamp + 600;
        bytes memory sig = _signSnack(caller, staker, profile, dl);
        vm.prank(caller);
        staking.feedWithSnack(ids, staker, profile, dl, sig, MAX);
    }

    function _ids(uint256 id) internal pure returns (uint256[] memory a) {
        a = new uint256[](1);
        a[0] = id;
    }

    function _signDaily(address buyer, uint256 fid, uint256 deadline) internal view returns (bytes memory) {
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(letters), block.chainid, buyer, fid, uint32(block.timestamp / 1 days), deadline))
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(SIGNER_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    function _signFreeDaily(address buyer, uint256 fid, uint256 deadline) internal view returns (bytes memory) {
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(letters), block.chainid, uint8(0), buyer, fid, uint32(block.timestamp / 1 days), deadline)) // uint8(0) = KIND_FREE_DAILY
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(SIGNER_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    function _signFreePack(address buyer, uint256 fid, uint256 nonce, uint256 deadline)
        internal
        view
        returns (bytes memory)
    {
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(letters), block.chainid, uint8(1), buyer, fid, nonce, deadline)) // uint8(1) = KIND_FREE_PACK
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(SIGNER_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    function _signRoll(uint256 id, address owner, uint8 li, bool success) internal view returns (bytes memory) {
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(rolls), block.chainid, id, owner, li, success))
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(SIGNER_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    function _signPrestige(uint256 id, uint256 tokenId, address owner, bool success)
        internal
        view
        returns (bytes memory)
    {
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(prestige), block.chainid, id, tokenId, owner, success))
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(SIGNER_PK, digest);
        return abi.encodePacked(r, s, v);
    }
    /// ERC-4906: marketplaces re-render a word when its look changes — raise and ascend both emit.
    function test_Words_metadataUpdateEvents() public {
        uint256 tokenId = _claimLower(alice, 0); // CRANE, all lowercase

        // raise position 0 via the Rolls path (words.applyUpgrade is rolls-only)
        vm.prank(address(rolls));
        vm.expectEmit(true, false, false, true, address(words));
        emit Words.MetadataUpdate(tokenId);
        words.applyUpgrade(tokenId, 0);

        vm.prank(address(prestige));
        vm.expectEmit(true, false, false, true, address(words));
        emit Words.MetadataUpdate(tokenId);
        words.bumpPrestige(tokenId);

        assertTrue(words.supportsInterface(bytes4(0x49064906)), "advertises ERC-4906");
    }

    // ---------------------------------------------------------------------------------------------
    // Audit fixes (2026-11-21 internal audit): each test is the exploit, now refused
    // ---------------------------------------------------------------------------------------------

    function _stake(address who, uint256 tokenId) internal {
        vm.startPrank(who);
        words.approve(address(staking), tokenId);
        staking.stake(tokenId);
        vm.stopPrank();
    }

    /// Unstake + restake used to set lastFed = now: a hungry Word was "fed" for gas, no snack burned.
    function test_Staking_restakeDoesNotFeed() public {
        vm.warp(1755000000);
        uint256 t = _claimLower(alice, 0);
        _stake(alice, t);
        assertEq(staking.hungerLevel(t), 0, "a first-ever stake starts fed");

        vm.warp(block.timestamp + 4 days);
        assertTrue(staking.isHungry(t), "hungry after 4 unfed days");

        vm.startPrank(alice);
        staking.unstake(t);
        words.approve(address(staking), t);
        staking.stake(t);
        vm.stopPrank();
        assertTrue(staking.isHungry(t), "restaking is not a meal");

        uint256 supply0 = word.totalSupply();
        _feedFree(alice, alice, alice, _ids(t)); // the free daily snack
        vm.prank(alice);
        staking.feed(t, MAX); // a second feed today: paid and burned, as before
        assertEq(supply0 - word.totalSupply(), SNACK, "feeding is still the only way back");
        assertEq(staking.hungerLevel(t), 0, "fed");
    }

    /// The advisor's attack on the pause rule: the jackpot and the yield snapshot read hunger at one
    /// public moment (00:05 UTC), so a player stakes just before it and unstakes just after, daily.
    /// The word must still go hungry without a snack.
    function test_Staking_snapshotDodgeStillGoesHungry() public {
        uint256 day0 = (1755000000 / 1 days) * 1 days; // a UTC midnight
        vm.warp(day0 + 4 minutes);
        uint256 t = _claimLower(alice, 0);
        bool sawHungry;
        for (uint256 d = 0; d < 10; d++) {
            vm.warp(day0 + d * 1 days + 4 minutes); // 00:04: stake
            vm.startPrank(alice);
            words.approve(address(staking), t);
            staking.stake(t);
            vm.stopPrank();
            vm.warp(day0 + d * 1 days + 5 minutes); // 00:05: the snapshot
            if (staking.isHungry(t)) sawHungry = true;
            vm.warp(day0 + d * 1 days + 7 minutes); // 00:07: unstake
            vm.prank(alice);
            staking.unstake(t);
        }
        assertTrue(sawHungry, "never fed for 10 days, yet never hungry at the snapshot");
    }

    /// The clock keeps running while a Word is out of staking: a restake is never a meal.
    function test_Staking_hungerClockRunsWhileUnstaked() public {
        vm.warp(1755000000);
        uint256 t = _claimLower(alice, 0);
        _stake(alice, t);
        vm.prank(alice);
        staking.unstake(t);
        vm.warp(block.timestamp + 4 days); // four days out of staking, never fed

        _stake(alice, t);
        assertTrue(staking.isHungry(t), "back in hungry: the time since the last meal is real");
        vm.prank(alice);
        staking.feed(t, MAX);
        assertEq(staking.hungerLevel(t), 0, "a snack is the way back");
    }

    /// Ids are the word's hash, so a dissolved word claimed again keeps its id. That new claim is a
    /// new Word and starts fed; it must not inherit the previous owner's hunger (Bugbot, #101).
    function test_Staking_reclaimedWordStartsFed() public {
        vm.warp(1755000000);
        uint256 t = _claimLower(alice, 0); // CRANE
        _stake(alice, t);
        vm.startPrank(alice);
        staking.unstake(t);
        vm.stopPrank();
        vm.warp(block.timestamp + 5 days); // long past hungry
        vm.prank(alice);
        words.dissolve(t, "CRANE");

        uint256 t2 = _claimLower(bob, 0); // the same word, claimed again by someone else
        assertEq(t2, t, "same id");
        _stake(bob, t2);
        assertEq(staking.hungerLevel(t2), 0, "a new claim starts fed");
    }

    /// Passing a word to another wallet is NOT a new claim: the clock keeps running.
    function test_Staking_transferKeepsTheClock() public {
        vm.warp(1755000000);
        uint256 t = _claimLower(alice, 0);
        _stake(alice, t);
        vm.prank(alice);
        staking.unstake(t);
        vm.warp(block.timestamp + 4 days);
        vm.prank(alice);
        words.transferFrom(alice, bob, t);
        _stake(bob, t);
        assertTrue(staking.isHungry(t), "a second wallet is no way around a snack");
    }

    /// With several rolls open on one letter, a player could reveal only the failures and bank the
    /// signed successes, keeping every later roll at the 85% cap.
    function test_Rolls_oneOpenRollPerLetter() public {
        _fundLower(alice, "AAAAA");
        _fundLower(alice, "B");
        _approveAll(alice);

        vm.prank(alice);
        uint256 id0 = rolls.commitLooseRoll(0, MAX);
        assertTrue(rolls.hasOpenRoll(alice, 0), "open");

        vm.prank(alice);
        vm.expectRevert(Rolls.RollOpen.selector);
        rolls.commitLooseRoll(0, MAX); // the same letter must resolve first

        vm.prank(alice);
        uint256 idB = rolls.commitLooseRoll(1, MAX); // another letter is independent
        rolls.reveal(idB, false, _signRoll(idB, alice, 1, false));

        // anyone can reveal (permissionless), which also frees the letter
        vm.prank(bob);
        rolls.reveal(id0, true, _signRoll(id0, alice, 0, true));
        assertFalse(rolls.hasOpenRoll(alice, 0), "resolved");
        assertEq(rolls.pityOf(alice, 0), 0, "a success resets pity before the next snapshot");

        vm.prank(alice);
        uint256 id1 = rolls.commitLooseRoll(0, MAX); // free again
        rolls.reveal(id1, false, _signRoll(id1, alice, 0, false));
        assertEq(rolls.pityOf(alice, 0), 1, "pity follows the curve");
    }

    /// A round (decisions.md #94) is one ordinary roll per letter: full fee each, consecutive ids, each
    /// letter's OWN pity snapshot, and each revealed on its own, so a round never changes the odds.
    function test_Rolls_roundIsOneRollPerLetter() public {
        _fundLower(alice, "AABC");
        _approveAll(alice);
        // A has one miss behind it, so its snapshot must be 1 while B's and C's are 0.
        vm.prank(alice);
        uint256 miss = rolls.commitLooseRoll(0, MAX);
        rolls.reveal(miss, false, _signRoll(miss, alice, 0, false));

        uint8[] memory round = new uint8[](3);
        round[0] = 0;
        round[1] = 1;
        round[2] = 2;
        uint256 balBefore = word.balanceOf(alice);
        uint256 poolBefore = feeRouter.poolBalance();
        uint256 nextId = rolls.commitCount();
        vm.prank(alice);
        uint256 first = rolls.commitLooseRolls(round, MAX);

        assertEq(first, nextId, "the first id is the next commit");
        assertEq(rolls.commitCount(), nextId + 3, "one commit per letter");
        assertEq(balBefore - word.balanceOf(alice), 3 * ROLL, "one full fee per letter");
        assertEq(feeRouter.poolBalance() - poolBefore, (3 * ROLL * 7500) / 10000, "routed as ROLL (75% pool)");
        uint32[3] memory wantPity = [uint32(1), 0, 0];
        for (uint256 k; k < 3; k++) {
            (address owner, uint8 li, uint8 kind,, bool revealed, uint32 p,) = rolls.commits(first + k);
            assertEq(owner, alice, "owner");
            assertEq(li, round[k], "in the order given");
            assertEq(kind, 0, "loose");
            assertFalse(revealed, "open");
            assertEq(p, wantPity[k], "each letter snapshots its own pity");
            assertTrue(rolls.hasOpenRoll(alice, round[k]), "each letter has its own open roll");
        }

        // Each reveal stands alone: A hits, B misses, C hits.
        rolls.reveal(first, true, _signRoll(first, alice, 0, true));
        rolls.reveal(first + 1, false, _signRoll(first + 1, alice, 1, false));
        rolls.reveal(first + 2, true, _signRoll(first + 2, alice, 2, true));
        assertEq(letters.balanceOf(alice, 0), 1, "one lowercase A left");
        assertEq(letters.balanceOf(alice, 26), 1, "A raised");
        assertEq(letters.balanceOf(alice, 1), 1, "B untouched by its miss");
        assertEq(letters.balanceOf(alice, 27), 0, "B not raised");
        assertEq(letters.balanceOf(alice, 28), 1, "C raised");
        assertEq(rolls.pityOf(alice, 0), 0, "A's hit reset its pity");
        assertEq(rolls.pityOf(alice, 1), 1, "B's miss raised its pity");
        assertEq(rolls.pityOf(alice, 2), 0, "C's hit kept it at 0");
    }

    /// A letter appears in a round at most once: a repeat would put two open rolls on one letter.
    function test_Rolls_roundRefusesARepeatedLetter() public {
        _fundLower(alice, "AAB");
        _approveAll(alice);
        uint8[] memory round = new uint8[](3);
        round[0] = 0;
        round[1] = 1;
        round[2] = 0;
        uint256 balBefore = word.balanceOf(alice);
        vm.prank(alice);
        vm.expectRevert(Rolls.RollOpen.selector);
        rolls.commitLooseRolls(round, MAX);
        assertEq(word.balanceOf(alice), balBefore, "nothing charged");
        assertFalse(rolls.hasOpenRoll(alice, 1), "nothing opened");
    }

    /// A letter whose roll is still open can't join a round until that roll is revealed.
    function test_Rolls_roundRefusesALetterWithAnOpenRoll() public {
        _fundLower(alice, "AB");
        _approveAll(alice);
        vm.prank(alice);
        uint256 open = rolls.commitLooseRoll(0, MAX);
        uint8[] memory round = new uint8[](2);
        round[0] = 1;
        round[1] = 0;
        vm.prank(alice);
        vm.expectRevert(Rolls.RollOpen.selector);
        rolls.commitLooseRolls(round, MAX);

        rolls.reveal(open, false, _signRoll(open, alice, 0, false));
        vm.prank(alice);
        uint256 first = rolls.commitLooseRolls(round, MAX); // free once it is revealed
        (,,,,, uint32 p,) = rolls.commits(first + 1);
        assertEq(p, 1, "A's snapshot carries the miss");
    }

    function test_Rolls_roundRefusesEmptyAndLettersNotHeld() public {
        _fundLower(alice, "A");
        _approveAll(alice);
        vm.prank(alice);
        vm.expectRevert(Rolls.NoRolls.selector);
        rolls.commitLooseRolls(new uint8[](0), MAX);

        uint8[] memory round = new uint8[](2);
        round[0] = 0;
        round[1] = 1; // alice holds no lowercase B
        vm.prank(alice);
        vm.expectRevert(Rolls.NoSuchLetter.selector);
        rolls.commitLooseRolls(round, MAX);

        round[1] = 26; // an uppercase id is not a letter index
        vm.prank(alice);
        vm.expectRevert(Rolls.NoSuchLetter.selector);
        rolls.commitLooseRolls(round, MAX);
    }

    /// Rolling several letters inside one Word (`commitWordRolls`) is one ordinary `commitWordRoll`
    /// per position: full fee each in one transfer, consecutive commit ids, each letter's OWN pity
    /// snapshot, and independent reveals that upgrade only the slots that hit.
    function test_Rolls_wordRoundIsOneRollPerPosition() public {
        uint256 tokenId = _claimLower(alice, 0); // CRANE (C=2, R=17, A=0, N=13, E=4)
        // Give C one prior miss so its pity snapshot is 1 while A and E are 0.
        _fundLower(alice, "C");
        vm.prank(alice);
        uint256 miss = rolls.commitLooseRoll(2, MAX);
        rolls.reveal(miss, false, _signRoll(miss, alice, 2, false));

        uint8[] memory positions = new uint8[](3);
        positions[0] = 0; // C (pity 1)
        positions[1] = 2; // A (pity 0)
        positions[2] = 4; // E (pity 0)
        uint256 balBefore = word.balanceOf(alice);
        uint256 poolBefore = feeRouter.poolBalance();
        uint256 nextId = rolls.commitCount();

        vm.prank(alice);
        uint256 first = rolls.commitWordRolls(tokenId, positions, MAX);

        assertEq(first, nextId, "first commit id");
        assertEq(rolls.commitCount(), nextId + 3, "one commit per position");
        assertEq(balBefore - word.balanceOf(alice), 3 * ROLL, "one full fee per position");
        assertEq(feeRouter.poolBalance() - poolBefore, (3 * ROLL * 7500) / 10000, "routed as ROLL");

        uint8[3] memory wantLi = [uint8(2), 0, 4];
        uint32[3] memory wantPity = [uint32(1), 0, 0];
        for (uint256 k; k < 3; k++) {
            _assertWordCommit(first + k, alice, wantLi[k], positions[k], wantPity[k], tokenId);
        }

        // Reveal: C hits, A misses, E hits.
        rolls.reveal(first, true, _signRoll(first, alice, 2, true));
        rolls.reveal(first + 1, false, _signRoll(first + 1, alice, 0, false));
        rolls.reveal(first + 2, true, _signRoll(first + 2, alice, 4, true));

        (, bool up0) = words.escrowLetter(tokenId, 0);
        (, bool up2) = words.escrowLetter(tokenId, 2);
        (, bool up4) = words.escrowLetter(tokenId, 4);
        assertTrue(up0, "C raised");
        assertFalse(up2, "A untouched on miss");
        assertTrue(up4, "E raised");
        assertEq(rolls.pityOf(alice, 2), 0, "C pity reset");
        assertEq(rolls.pityOf(alice, 0), 1, "A pity bumped");
        assertEq(rolls.pityOf(alice, 4), 0, "E pity reset");
    }

    function _assertWordCommit(
        uint256 commitId,
        address wantOwner,
        uint8 wantLi,
        uint8 wantPos,
        uint32 wantPity,
        uint256 wantTokenId
    ) internal view {
        (address owner, uint8 li, uint8 kind, uint8 pos, bool revealed, uint32 p, uint256 tid) = rolls.commits(commitId);
        assertEq(owner, wantOwner, "beneficial owner");
        assertEq(li, wantLi, "letter index");
        assertEq(kind, 1, "KIND_WORD");
        assertEq(pos, wantPos, "position");
        assertFalse(revealed, "open");
        assertEq(p, wantPity, "pity snapshot");
        assertEq(tid, wantTokenId, "tokenId");
    }

    /// A caretaker of a staked Word may call `commitWordRolls`, paying from `msg.sender` while
    /// keying commits and pity on the staker. An unrelated caller reverts `NotBeneficialOwner`.
    function test_Rolls_wordRoundAllowsCaretakerOnStakedWord() public {
        uint256 tokenId = _claimLower(alice, 0); // CRANE
        _stake(alice, tokenId);
        _approveAll(bob);

        uint8[] memory positions = new uint8[](2);
        positions[0] = 1; // R
        positions[1] = 3; // N

        vm.prank(bob);
        vm.expectRevert(Rolls.NotBeneficialOwner.selector);
        rolls.commitWordRolls(tokenId, positions, MAX);

        vm.prank(alice);
        staking.setCaretaker(bob, true);

        uint256 aliceBal = word.balanceOf(alice);
        uint256 bobBal = word.balanceOf(bob);
        vm.prank(bob);
        uint256 first = rolls.commitWordRolls(tokenId, positions, MAX);

        assertEq(word.balanceOf(alice), aliceBal, "staker pays nothing");
        assertEq(bobBal - word.balanceOf(bob), 2 * ROLL, "caretaker pays both rolls");
        (address owner0,,,,,,) = rolls.commits(first);
        (address owner1,,,,,,) = rolls.commits(first + 1);
        assertEq(owner0, alice, "keyed on staker");
        assertEq(owner1, alice, "keyed on staker");
    }

    /// `commitWordRolls` refuses empty lists, already-raised slots, repeated positions, and two
    /// positions holding the same letter (`APPLE` has two P's -> `RollOpen`), charging nothing.
    function test_Rolls_wordRoundGuards() public {
        // Single-leaf tree for APPLE so we can verify two positions with the same letter ('P').
        bytes32 appleLeaf = keccak256(bytes.concat(keccak256(abi.encode("APPLE", uint8(0), _salt("APPLE")))));
        words.setDictionaryRoot(appleLeaf);
        _fundLower(alice, "APPLE");
        _approveAll(alice);
        vm.prank(alice);
        uint256 tokenId = words.claim("APPLE", 0, _salt("APPLE"), 0, new bytes32[](0), MAX);

        uint256 balBefore = word.balanceOf(alice);
        vm.prank(alice);
        vm.expectRevert(Rolls.NoRolls.selector);
        rolls.commitWordRolls(tokenId, new uint8[](0), MAX);

        // Same letter at two distinct positions (pos 1 = P, pos 2 = P) reverts RollOpen.
        uint8[] memory dupLetter = new uint8[](3);
        dupLetter[0] = 0; // A
        dupLetter[1] = 1; // P
        dupLetter[2] = 2; // P
        vm.prank(alice);
        vm.expectRevert(Rolls.RollOpen.selector);
        rolls.commitWordRolls(tokenId, dupLetter, MAX);
        assertEq(word.balanceOf(alice), balBefore, "nothing charged on dup letter");
        assertFalse(rolls.hasOpenRoll(alice, 0), "nothing left open");

        // Raise pos 0 (A), then try to include pos 0 in a round -> AlreadyRaised.
        vm.prank(alice);
        uint256 single = rolls.commitWordRoll(tokenId, 0, MAX);
        rolls.reveal(single, true, _signRoll(single, alice, 0, true));

        uint8[] memory withRaised = new uint8[](2);
        withRaised[0] = 0; // already UPPERCASE
        withRaised[1] = 3; // L
        vm.prank(alice);
        vm.expectRevert(Rolls.AlreadyRaised.selector);
        rolls.commitWordRolls(tokenId, withRaised, MAX);
    }

    /// A stale signed success (the letter is gone by reveal) is a no-op, and it still frees the letter.
    function test_Rolls_noopRevealStillClearsTheOpenRoll() public {
        _fundLower(alice, "A");
        _approveAll(alice);
        vm.prank(alice);
        uint256 id = rolls.commitLooseRoll(0, MAX);
        vm.prank(alice);
        letters.safeTransferFrom(alice, bob, 0, 1, ""); // spend the letter before the reveal
        rolls.reveal(id, true, _signRoll(id, alice, 0, true));
        assertFalse(rolls.hasOpenRoll(alice, 0), "cleared on the no-op path too");
    }

    function test_Prestige_noopRevealStillClearsTheOpenAttempt() public {
        uint256 tokenId = _claimUpper(alice, 1);
        _approveAll(alice);
        _stake(alice, tokenId);
        vm.startPrank(alice);
        uint256 id = prestige.commitPrestige(tokenId, MAX);
        staking.unstake(tokenId);
        vm.stopPrank();
        prestige.reveal(id, true, _signPrestige(id, tokenId, alice, true)); // no-op: unstaked
        assertFalse(prestige.attemptOpen(tokenId), "cleared on the no-op path too");
    }

    function _signPackFor(address l, uint256 id, address buyer, uint8[] memory idx) internal view returns (bytes memory) {
        bytes32 digest =
            MessageHashUtils.toEthSignedMessageHash(keccak256(abi.encode(l, block.chainid, id, buyer, idx)));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(SIGNER_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    /// Commits used to take the fee without reserving supply: at sell-out, the last buyers' paid
    /// commits could never be revealed (no expiry, no refund). Now the commit itself refuses.
    function test_Letters_soldOutRefusesBeforeTakingTheFee() public {
        uint32[26] memory tiny;
        uint32[26] memory noForge;
        for (uint8 i = 0; i < 26; i++) {
            tiny[i] = 1; // 26 letters in the whole game
        }
        LettersHarness l = new LettersHarness(word, feeRouter, tiny, noForge, PACK, DAILY, signer, "", address(this));
        feeRouter.setCollector(address(l), true);
        assertEq(l.unreservedSupply(), 26);

        vm.startPrank(alice);
        word.approve(address(l), type(uint256).max);
        uint256[] memory ids = new uint256[](5);
        for (uint256 k = 0; k < 5; k++) {
            ids[k] = l.commitPack(MAX); // 25 letters promised
        }
        uint256 balBefore = word.balanceOf(alice);
        vm.expectRevert(Letters.SoldOut.selector);
        l.commitPack(MAX); // only 1 letter left: refused, so no fee is taken
        vm.stopPrank();
        assertEq(word.balanceOf(alice), balBefore, "no fee for an unrevealable commit");
        assertEq(l.unreservedSupply(), 1);

        // every accepted commit is still revealable: 25 distinct uncapped letters exist
        for (uint256 k = 0; k < 5; k++) {
            uint8[] memory draw = new uint8[](5);
            for (uint8 j = 0; j < 5; j++) {
                draw[j] = uint8(k * 5 + j);
            }
            l.reveal(ids[k], draw, _signPackFor(address(l), ids[k], alice, draw));
        }
        assertEq(l.unreservedSupply(), 1, "reveals consume only what the commits reserved");
        uint256 minted;
        for (uint8 i = 0; i < 26; i++) {
            minted += l.mintedEver(i);
        }
        assertEq(minted, 25, "the books agree: cap 26 = 25 minted + 1 unreserved");
    }

    // ---------------------------------------------------------------------------------------------
    // Linked wallets: caretakers (Staking.setCaretaker) and pull-then-act with standard approvals
    // ---------------------------------------------------------------------------------------------

    address carol = makeAddr("carol");

    function _care(address staker, address wallet) internal {
        vm.prank(staker);
        staking.setCaretaker(wallet, true);
    }

    /// A caretaker feeds with the STAKER's free snack, and pays for every other snack itself.
    function test_Caretaker_feedsWithTheStakersFreeSnack() public {
        uint256 t1 = _claimLower(alice, 0);
        uint256 t2 = _claimLower(alice, 1);
        _stake(alice, t1);
        _stake(alice, t2);
        _care(alice, bob);
        _approveAll(bob);

        uint256 aliceBal = word.balanceOf(alice);
        uint256 bobBal = word.balanceOf(bob);
        _feedFree(bob, alice, alice, _ids(t1)); // the staker's profile's free snack
        assertEq(word.balanceOf(bob), bobBal, "the free snack costs the caretaker nothing");
        assertEq(staking.freeSnackDayPlusOne(alice), uint32(block.timestamp / 1 days) + 1, "alice's free snack is used");
        assertEq(staking.freeSnackDayPlusOne(bob), 0, "bob's own free snack is untouched");

        vm.prank(bob);
        staking.feed(t2, MAX); // paid, by the caller
        assertEq(bobBal - word.balanceOf(bob), SNACK, "the caretaker pays the second snack");
        assertEq(word.balanceOf(alice), aliceBal, "the staker pays nothing");
        assertEq(staking.lastFed(t2), block.timestamp, "fed");
    }

    /// Two caretakers can't bring two free snacks: there is one per staker per UTC day.
    function test_Caretaker_cannotMultiplyFreeSnacks() public {
        uint256 t1 = _claimLower(alice, 0);
        uint256 t2 = _claimLower(alice, 1);
        _stake(alice, t1);
        _stake(alice, t2);
        _care(alice, bob);
        _care(alice, carol);
        _approveAll(bob);
        word.mint(carol, 1e30);
        _approveAll(carol);

        // bob and carol are in profiles of their own, but a voucher names the STAKER's profile.
        uint256 supply0 = word.totalSupply();
        _feedFree(bob, alice, alice, _ids(t1));
        _feedFree(carol, alice, alice, _ids(t2));
        assertEq(supply0 - word.totalSupply(), SNACK, "exactly one free snack between them");
    }

    /// In one feedMany, each staker's free snack covers one of its own words; the caller pays the rest.
    function test_Caretaker_feedWithSnackFreesOnlyTheFirst() public {
        uint256 t1 = _claimLower(alice, 0);
        uint256 t2 = _claimLower(alice, 1);
        uint256 t3 = _claimLower(bob, 2);
        _stake(alice, t1);
        _stake(alice, t2);
        _stake(bob, t3);
        _care(alice, bob);
        _approveAll(bob);

        uint256 bobBal = word.balanceOf(bob);
        uint256[] memory ids = new uint256[](3);
        ids[0] = t1; // alice's profile's free snack
        ids[1] = t2; // paid by bob
        ids[2] = t3; // paid by bob: its free snack is bob's profile's, on a voucher of its own
        _feedFree(bob, alice, alice, ids);
        assertEq(bobBal - word.balanceOf(bob), 2 * SNACK, "one free snack per voucher");
        _feedFree(bob, bob, bob, _ids(t3));
        assertEq(bobBal - word.balanceOf(bob), 2 * SNACK, "bob's profile's own free snack");

        vm.prank(bob);
        staking.feedMany(ids, MAX); // plain feedMany pays for all
        assertEq(bobBal - word.balanceOf(bob), 5 * SNACK, "feedMany always pays");
    }

    /// A caretaker's paid snack never touches the staker's standing allowance to Staking.
    function test_Caretaker_neverSpendsTheStakersWord() public {
        uint256 t1 = _claimLower(alice, 0); // alice approved Staking for the max
        _stake(alice, t1);
        _care(alice, bob); // bob holds $WORD but approved nothing
        vm.prank(alice);
        staking.feed(t1, MAX); // alice uses her own free snack

        uint256 aliceBal = word.balanceOf(alice);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, address(staking), 0, SNACK));
        staking.feed(t1, MAX);
        assertEq(word.balanceOf(alice), aliceBal, "alice's allowance was never used");
    }

    /// Only named wallets feed. Words operator approval grants nothing on Staking, and revoking works.
    function test_Caretaker_onlyNamedWalletsAndRevocable() public {
        word.mint(carol, 1e30);
        uint256 t1 = _claimLower(alice, 0);
        uint256 t3 = _claimLower(carol, 2);
        _stake(alice, t1);
        _stake(carol, t3);
        _approveAll(bob);

        // a Words operator (a marketplace, or anyone alice approved) is not a caretaker
        vm.prank(alice);
        words.setApprovalForAll(bob, true);
        vm.prank(bob);
        vm.expectRevert(Staking.NotStaker.selector);
        staking.feed(t1, MAX);

        _care(alice, bob);
        vm.prank(bob);
        staking.feed(t1, MAX);

        // alice's caretaker is nobody else's
        vm.prank(bob);
        vm.expectRevert(Staking.NotStaker.selector);
        staking.feed(t3, MAX);

        vm.prank(alice);
        staking.setCaretaker(bob, false);
        vm.warp(block.timestamp + 1 days);
        vm.prank(bob);
        vm.expectRevert(Staking.NotStaker.selector);
        staking.feed(t1, MAX);
    }

    function test_Caretaker_setterRejectsZeroAndSelfAndEmits() public {
        vm.startPrank(alice);
        vm.expectRevert(Staking.BadCaretaker.selector);
        staking.setCaretaker(address(0), true);
        vm.expectRevert(Staking.BadCaretaker.selector);
        staking.setCaretaker(alice, true);
        vm.expectEmit(true, true, false, true, address(staking));
        emit Staking.CaretakerSet(alice, bob, true);
        staking.setCaretaker(bob, true);
        vm.stopPrank();
        assertTrue(staking.isCaretaker(alice, bob));
        assertFalse(staking.isCaretaker(bob, alice), "one way only");
    }

    /// A caretaker rolls a staked word: the caller pays; the commit, its open-roll slot, and pity stay the owner's.
    function test_Caretaker_rollsAStakedWordUnderTheOwnersPity() public {
        uint256 t = _claimLower(alice, 0); // CRANE
        _stake(alice, t);
        _care(alice, bob);
        _approveAll(bob);

        uint256 aliceBal = word.balanceOf(alice);
        uint256 bobBal = word.balanceOf(bob);
        vm.prank(bob);
        uint256 id0 = rolls.commitWordRoll(t, 0, MAX); // C = letter index 2
        (address owner,,,,,,) = rolls.commits(id0);
        assertEq(owner, alice, "the commit names the beneficial owner");
        assertEq(bobBal - word.balanceOf(bob), ROLL, "the caretaker pays");
        assertEq(word.balanceOf(alice), aliceBal, "the owner pays nothing");

        vm.prank(alice);
        vm.expectRevert(Rolls.RollOpen.selector);
        rolls.commitWordRoll(t, 0, MAX); // one open roll per (owner, letter), whichever wallet opened it

        rolls.reveal(id0, false, _signRoll(id0, alice, 2, false));
        assertEq(rolls.pityOf(alice, 2), 1, "a miss raises the owner's pity");
        assertEq(rolls.pityOf(bob, 2), 0, "the caretaker has no streak of its own");

        vm.prank(bob);
        uint256 id1 = rolls.commitWordRoll(t, 0, MAX);
        rolls.reveal(id1, true, _signRoll(id1, alice, 2, true));
        assertEq(uint8(words.caseOf(t)), uint8(CaseState.Mixed), "the escrowed C is raised");
        assertEq(words.ownerOf(t), address(staking), "the word never left Staking");
    }

    /// A caretaker acts only on STAKED words: a word the owner merely holds moves with approvals instead.
    function test_Caretaker_cannotRollAHeldWord() public {
        uint256 t = _claimLower(alice, 0); // held by alice, not staked
        _care(alice, bob);
        _approveAll(bob);
        vm.prank(bob);
        vm.expectRevert(Rolls.NotBeneficialOwner.selector);
        rolls.commitWordRoll(t, 0, MAX);
    }

    /// With Staking unset on Rolls, the caretaker branch is skipped cleanly (no call to address(0)).
    function test_Caretaker_rollsCheckSurvivesUnsetStaking() public {
        uint256 t = _claimLower(alice, 0);
        _care(alice, bob);
        _approveAll(bob);
        rolls.setStaking(IStaking(address(0)));
        vm.prank(bob);
        vm.expectRevert(Rolls.NotBeneficialOwner.selector);
        rolls.commitWordRoll(t, 0, MAX);
    }

    /// A caretaker ascends a staked word. The commit names the STAKER, so a signed success lands.
    function test_Caretaker_ascendsAndTheCommitNamesTheStaker() public {
        uint256 t = _claimUpper(alice, 0);
        _approveAll(bob);
        _care(alice, bob);

        vm.prank(bob);
        vm.expectRevert(Prestige.NotBeneficialOwner.selector);
        prestige.commitPrestige(t, MAX); // unstaked: nobody can ascend it, caretaker or not

        _stake(alice, t);
        uint256 bobBal = word.balanceOf(bob);
        vm.expectEmit(true, true, true, true, address(prestige));
        emit Prestige.PrestigeCommitted(0, t, alice, 0); // indexers find the commit by the staker
        vm.prank(bob);
        uint256 id = prestige.commitPrestige(t, MAX);
        (, address owner,,,) = prestige.commits(id);
        assertEq(owner, alice, "the commit names the staker");
        assertEq(bobBal - word.balanceOf(bob), PRESTIGE_FEE + SNACK, "the caretaker pays the fee and the snack");
        prestige.reveal(id, true, _signPrestige(id, t, alice, true));
        assertEq(words.prestigeLevel(t), 1, "the signed success lands");

        vm.prank(carol);
        vm.expectRevert(Prestige.NotBeneficialOwner.selector);
        prestige.commitPrestige(t, MAX); // a stranger still can't
    }

    /// Fed only by a caretaker, the word stays in the jackpot, and the pot pays the staker.
    function test_Caretaker_feedingKeepsTheJackpotWithTheStaker() public {
        vm.warp(1755000000);
        _approveAll(bob);
        vm.prank(bob);
        letters.commitPack(MAX); // funds the pot

        uint256 t = _claimLower(alice, 0); // CRANE, the day's answer
        _stake(alice, t);
        _care(alice, bob);
        for (uint256 d = 0; d < 4; d++) {
            vm.warp(block.timestamp + 1 days);
            vm.prank(bob);
            staking.feed(t, MAX);
        }
        assertFalse(staking.isHungry(t), "fed by the caretaker");

        uint256 pot = feeRouter.jackpotBalance();
        uint256 aliceBefore = word.balanceOf(alice);
        uint256 bobBefore = word.balanceOf(bob);
        vm.prank(keeper);
        assertTrue(jackpot.resolve("CRANE", keccak256("salt1"), bytes32(0)), "eligible");
        assertEq(word.balanceOf(alice) - aliceBefore, pot, "the staker wins the pot");
        assertEq(word.balanceOf(bob), bobBefore, "the caretaker gets nothing");
    }

    /// No contract change: with standard approvals, a second wallet pulls letters and $WORD, then claims.
    function test_LinkedWallet_pullLettersAndWordThenClaim() public {
        _fundLower(alice, "CRANE");
        vm.startPrank(alice);
        letters.setApprovalForAll(bob, true); // alice lets her other wallet move her letters
        word.approve(bob, CLAIM); // and a bounded amount of her $WORD
        vm.stopPrank();
        _approveAll(bob); // bob's own game approvals

        uint256[] memory ids = new uint256[](5);
        uint256[] memory amounts = new uint256[](5);
        bytes memory b = bytes("CRANE");
        for (uint256 k = 0; k < 5; k++) {
            ids[k] = uint8(b[k]) - 65;
            amounts[k] = 1;
        }
        uint256 bobBal = word.balanceOf(bob);
        vm.startPrank(bob);
        letters.safeBatchTransferFrom(alice, bob, ids, amounts, "");
        word.transferFrom(alice, bob, CLAIM);
        uint256 t = words.claim("CRANE", 0, _salt("CRANE"), 0, _proof(0), MAX);
        vm.stopPrank();
        assertEq(words.ownerOf(t), bob, "the word lands in the acting wallet");
        assertEq(word.balanceOf(bob), bobBal, "the fee came from alice's wallet, through bob");
        assertEq(letters.balanceOf(alice, 2), 0, "alice's letters were spent");
    }

    /// Pulling a letter away from an open loose roll turns that roll's signed success into a no-op.
    /// The client must never pull a lowercase letter while the source wallet has a roll open on it.
    function test_LinkedWallet_pullUnderAnOpenRollVoidsTheSuccess() public {
        _fundLower(alice, "C");
        _approveAll(alice);
        vm.prank(alice);
        uint256 id = rolls.commitLooseRoll(2, MAX);
        vm.prank(alice);
        letters.setApprovalForAll(bob, true);
        vm.prank(bob);
        letters.safeTransferFrom(alice, bob, 2, 1, "");
        rolls.reveal(id, true, _signRoll(id, alice, 2, true));
        assertEq(letters.balanceOf(bob, 2), 1, "still lowercase: the paid success did nothing");
        assertEq(letters.balanceOf(bob, 28) + letters.balanceOf(alice, 28), 0, "no UPPERCASE C anywhere");
    }

    /// Without diff B, a caretaker cannot unstake: only the staker moves a Word out of Staking.
    function test_Caretaker_cannotUnstake() public {
        uint256 t = _claimLower(alice, 0);
        _stake(alice, t);
        _care(alice, bob);
        vm.prank(bob);
        vm.expectRevert(Staking.NotStaker.selector);
        staking.unstake(t);
    }

    /// Audit scan (2026-11-24): a Word sent straight to Staking (not through stake()) is refused, since
    /// it would get no staker and could never come back out. Staking still takes Words via stake().
    function test_Staking_refusesWordsSentDirectly() public {
        uint256 t = _claimLower(alice, 0);
        vm.prank(alice);
        vm.expectRevert(Staking.UnexpectedTransfer.selector);
        words.safeTransferFrom(alice, address(staking), t);
        assertEq(words.ownerOf(t), alice, "the Word stays with its owner");
        _stake(alice, t);
        assertEq(staking.stakerOf(t), alice, "stake() still works");
    }

    // ---------------------------------------------------------------------------------------------
    // Letters — bounded rare-letter Forge hook
    // ---------------------------------------------------------------------------------------------

    function test_Letters_forgeDisabledByDefaultAndOwnerGated() public {
        assertEq(letters.forger(), address(0));
        uint8[5] memory burn5 = [uint8(0), 1, 2, 3, 4];

        vm.prank(alice);
        vm.expectRevert(Letters.NotForger.selector);
        letters.forge(alice, burn5, 16);

        // Non-owner cannot wire forger.
        vm.prank(alice);
        vm.expectRevert();
        letters.setForger(alice);
    }

    function test_Letters_forgeBurnsFiveAndMintsFromSeparateForgeCap() public {
        address forgerAddr = makeAddr("forger");
        vm.etch(forgerAddr, hex"00"); // a Forge must be a contract (decisions.md #95)
        letters.setForger(forgerAddr);
        assertEq(letters.forger(), forgerAddr);

        // Fund alice with 5 distinct lowercase letters + 5 duplicate 'E's (id 4).
        letters.mintLower(alice, 0, 1);
        letters.mintLower(alice, 1, 1);
        letters.mintLower(alice, 2, 1);
        letters.mintLower(alice, 3, 1);
        letters.mintLower(alice, 4, 6);

        uint256 unreservedBefore = letters.unreservedSupply();
        uint32 mintedEverQBefore = letters.mintedEver(16);

        // 1) Forge 5 distinct lowercase letters into Q (id 16, forgeCap = 2).
        uint8[5] memory distinct5 = [uint8(0), 1, 2, 3, 4];
        vm.prank(forgerAddr);
        vm.expectEmit(true, false, false, true, address(letters));
        emit Letters.Forged(alice, distinct5, 16);
        letters.forge(alice, distinct5, 16);

        assertEq(letters.balanceOf(alice, 0), 0);
        assertEq(letters.balanceOf(alice, 4), 5);
        assertEq(letters.balanceOf(alice, 16), 1);
        assertEq(letters.forgeMinted(16), 1);
        assertEq(letters.mintedEver(16), mintedEverQBefore, "primary mintedEver untouched");
        assertEq(letters.unreservedSupply(), unreservedBefore, "primary unreservedSupply untouched");

        // 2) Forge 5 identical lowercase E's into the second (last) Q in forgeCap.
        uint8[5] memory dup5 = [uint8(4), 4, 4, 4, 4];
        vm.prank(forgerAddr);
        letters.forge(alice, dup5, 16);
        assertEq(letters.balanceOf(alice, 4), 0);
        assertEq(letters.balanceOf(alice, 16), 2);
        assertEq(letters.forgeMinted(16), 2);

        // 3) Third Q reverts ForgeCapExceeded even if alice has letters.
        letters.mintLower(alice, 4, 5);
        vm.prank(forgerAddr);
        vm.expectRevert(Letters.ForgeCapExceeded.selector);
        letters.forge(alice, dup5, 16);

        // 4) Non-grail (e.g. 'A' = 0, forgeCap = 0) always reverts ForgeCapExceeded.
        vm.prank(forgerAddr);
        vm.expectRevert(Letters.ForgeCapExceeded.selector);
        letters.forge(alice, dup5, 0);

        // 5) Uppercase input (>= 26) or out-of-range mintIndex or zero holder reverts BadForge.
        uint8[5] memory withUpper = [uint8(4), 4, 4, 4, 30];
        vm.prank(forgerAddr);
        vm.expectRevert(Letters.BadForge.selector);
        letters.forge(alice, withUpper, 9);

        vm.prank(forgerAddr);
        vm.expectRevert(Letters.BadForge.selector);
        letters.forge(alice, dup5, 26);

        vm.prank(forgerAddr);
        vm.expectRevert(Letters.BadForge.selector);
        letters.forge(address(0), dup5, 9);

        // 6) Owner can disable the Forge by setting forger back to address(0).
        letters.setForger(address(0));
        vm.prank(forgerAddr);
        vm.expectRevert(Letters.NotForger.selector);
        letters.forge(alice, dup5, 9);
    }

    // --- the owner key can't name itself, a wallet, or a new contract to a role that moves players' value
    //     (decisions.md #95; the owner, 2026-12-01: "contracts only, set once") ----------------------

    function test_FeeRouter_payersAreContractsNamedOnce() public {
        FeeRouter fresh = new FeeRouter(word, treasury, address(this));
        address wallet = makeAddr("wallet");

        // A wallet can't be a payer, and neither can the owner (this test contract is the owner).
        vm.expectRevert(FeeRouter.PayerNotAContract.selector);
        fresh.setPayers(wallet, address(jackpot), address(bounty));
        vm.expectRevert(FeeRouter.PayerNotAContract.selector);
        fresh.setPayers(address(yield_), address(this), address(bounty));
        vm.expectRevert(FeeRouter.ZeroAddress.selector);
        fresh.setPayers(address(yield_), address(jackpot), address(0));

        fresh.setPayers(address(yield_), address(jackpot), address(bounty));
        assertEq(fresh.poolPayer(), address(yield_));

        // Once named, never again: not to another contract, not even to the same three.
        vm.expectRevert(FeeRouter.PayersAlreadySet.selector);
        fresh.setPayers(address(jackpot), address(yield_), address(bounty));
        vm.expectRevert(FeeRouter.PayersAlreadySet.selector);
        fresh.setPayers(address(yield_), address(jackpot), address(bounty));

        // And the suite's own router, wired in setUp, is closed too.
        vm.expectRevert(FeeRouter.PayersAlreadySet.selector);
        feeRouter.setPayers(address(yield_), address(jackpot), address(bounty));
    }

    function test_Letters_upgradersAreContractsAndLockForGood() public {
        // Not an address without code, and not the owner. (A wallet with an EIP-7702 delegation has
        // code, so it would pass: the check refuses the owner key, not every wallet.)
        vm.expectRevert(Letters.RoleNotAContract.selector);
        letters.setUpgrader(makeAddr("wallet"), true);
        vm.expectRevert(Letters.RoleNotAContract.selector);
        letters.setUpgrader(address(this), true);

        letters.setUpgrader(address(prestige), true); // any deployed contract, before the lock
        assertTrue(letters.isUpgrader(address(prestige)));

        vm.expectEmit(false, false, false, true, address(letters));
        emit Letters.UpgradersLocked();
        letters.lockUpgraders();
        assertTrue(letters.upgradersLocked());

        // After the lock nothing can be added, but a role can still be taken away.
        vm.expectRevert(Letters.RoleLocked.selector);
        letters.setUpgrader(address(staking), true);
        letters.setUpgrader(address(prestige), false);
        assertFalse(letters.isUpgrader(address(prestige)));
        vm.expectRevert(Letters.RoleLocked.selector);
        letters.setUpgrader(address(prestige), true);

        // Rolls and Words, named before the lock, still raise letters.
        assertTrue(letters.isUpgrader(address(rolls)));
        assertTrue(letters.isUpgrader(address(words)));

        // Only the owner locks.
        vm.prank(alice);
        vm.expectRevert();
        letters.lockUpgraders();
    }

    function test_Letters_forgeIsNamedOnceAndNeverReplaced() public {
        address first = makeAddr("forge-1");
        address second = makeAddr("forge-2");
        vm.etch(first, hex"00");
        vm.etch(second, hex"00");

        vm.expectRevert(Letters.RoleNotAContract.selector);
        letters.setForger(makeAddr("wallet"));
        vm.expectRevert(Letters.RoleNotAContract.selector);
        letters.setForger(address(this));
        assertFalse(letters.forgerNamed());

        letters.setForger(first);
        assertTrue(letters.forgerNamed());

        vm.expectRevert(Letters.RoleLocked.selector);
        letters.setForger(second);

        // Switching it off always works; switching it back on, or to another, never does.
        letters.setForger(address(0));
        assertEq(letters.forger(), address(0));
        vm.expectRevert(Letters.RoleLocked.selector);
        letters.setForger(first);
        vm.expectRevert(Letters.RoleLocked.selector);
        letters.setForger(second);
    }

    /// decisions.md #95, the owner's "add a lock, use it later" (Bugbot on #482): Words' two raisers
    /// take only a contract that isn't the owner, stay replaceable until `lockRaisers`, and never
    /// change after it. The deploy doesn't lock (tests/owner-key-limits.test.ts).
    function test_Words_raisersAreContractsAndLockWhenTheOwnerSays() public {
        vm.expectRevert(Words.RoleNotAContract.selector);
        words.setRolls(makeAddr("wallet"));
        vm.expectRevert(Words.RoleNotAContract.selector);
        words.setPrestige(address(this));
        vm.expectRevert(Words.ZeroAddress.selector);
        words.setRolls(address(0));

        // Before the lock a contract can still be replaced (a new Prestige, as DeployPrestigeLadder does).
        words.setPrestige(address(staking));
        assertEq(words.prestige(), address(staking));
        words.setPrestige(address(prestige));
        assertFalse(words.raisersLocked());

        vm.prank(alice);
        vm.expectRevert();
        words.lockRaisers();

        vm.expectEmit(false, false, false, true, address(words));
        emit Words.RaisersLocked();
        words.lockRaisers();
        assertTrue(words.raisersLocked());

        vm.expectRevert(Words.RoleLocked.selector);
        words.setRolls(address(staking));
        vm.expectRevert(Words.RoleLocked.selector);
        words.setPrestige(address(staking));
        vm.expectRevert(Words.RoleLocked.selector);
        words.setPrestige(address(prestige)); // not even the same one again
        assertEq(words.rolls(), address(rolls));
        assertEq(words.prestige(), address(prestige));

        // The locked raisers still work: a word roll raises its letter.
        uint256 t = _claimLower(alice, 0);
        _approveAll(alice);
        vm.prank(alice);
        uint256 id = rolls.commitWordRoll(t, 0, MAX);
        rolls.reveal(id, true, _signRoll(id, alice, 2, true));
        (, bool isUp) = words.escrowLetter(t, 0);
        assertTrue(isUp, "a roll after the lock still raises the letter");
    }

    /// The same for Rolls' Staking: a contract that isn't the owner (or unset), until `lockStaking`.
    function test_Rolls_stakingIsAContractAndLocksWhenTheOwnerSays() public {
        vm.expectRevert(Rolls.RoleNotAContract.selector);
        rolls.setStaking(IStaking(makeAddr("wallet")));
        vm.expectRevert(Rolls.RoleNotAContract.selector);
        rolls.setStaking(IStaking(address(this)));

        // Unsetting only takes power away, so it works before the lock; locking it unset doesn't.
        rolls.setStaking(IStaking(address(0)));
        vm.expectRevert(Rolls.ZeroAddress.selector);
        rolls.lockStaking();
        rolls.setStaking(IStaking(address(staking)));

        vm.prank(alice);
        vm.expectRevert();
        rolls.lockStaking();

        vm.expectEmit(false, false, false, true, address(rolls));
        emit Rolls.StakingLocked();
        rolls.lockStaking();
        assertTrue(rolls.stakingLocked());

        vm.expectRevert(Rolls.RoleLocked.selector);
        rolls.setStaking(IStaking(address(0)));
        vm.expectRevert(Rolls.RoleLocked.selector);
        rolls.setStaking(IStaking(address(prestige)));
        assertEq(address(rolls.staking()), address(staking));
    }

    function test_FeeRouter_acceptsShopAndForgeSources() public {
        uint256 amt = 1000e18;
        word.mint(address(feeRouter), amt * 2);

        feeRouter.setCollector(address(this), true);
        uint256 poolBefore = feeRouter.poolBalance();
        uint256 jpBefore = feeRouter.jackpotBalance();

        feeRouter.route(FeeSource.SHOP, amt);
        assertEq(feeRouter.poolBalance(), poolBefore + amt, "SHOP routes 100% to pool");
        assertEq(feeRouter.jackpotBalance(), jpBefore, "SHOP sends 0 to jackpot");

        feeRouter.route(FeeSource.FORGE, amt);
        assertEq(feeRouter.poolBalance(), poolBefore + amt + (amt * 7500) / 10000, "FORGE routes 75% to pool");
        assertEq(feeRouter.jackpotBalance(), jpBefore + (amt * 1000) / 10000, "FORGE routes 10% to jackpot");
    }
}
