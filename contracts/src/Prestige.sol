// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IWords, CaseState} from "./interfaces/IWords.sol";
import {IStaking} from "./interfaces/IStaking.sol";
import {IFeeRouter, FeeSource} from "./interfaces/IFeeRouter.sol";
import {FeeCollector} from "./FeeCollector.sol";
import {RepegKeeper} from "./RepegKeeper.sol";

/**
 * @title Prestige
 * @notice Ascension, the WORD LADDER: a full-UPPERCASE staked Word climbs through `maxLevel` stages
 *         (default 5: Gilded 1–4, then Holographic) — the late-game DEPTH sink for the UPPERCASE
 *         cohort. Each stage costs more than the last: an attempt from level L pays
 *         `prestigeFee × (L + 1)` (see `stageFee`), so the price keeper still repegs ONE number, the
 *         base. Each attempt also burns a snack and resolves on the same commit→signed-reveal as
 *         rolls; the backend signer draws at that stage's odds, read from the stage the commit
 *         records (`PrestigeCommit.level`). SUCCESS bumps the level (monotonic, never decremented);
 *         FAILURE is an explicit no-op — the level, case, and escrowed letters are untouched (same
 *         compliance stance as rolls). Each level multiplies that word's yield & bounty weight,
 *         applied off-chain by the distributors (a bigger slice of the *same* fixed pool — never
 *         enlarging it, so it stays solvency-neutral).
 */
contract Prestige is Ownable2Step, ReentrancyGuard, FeeCollector, RepegKeeper {
    IWords public immutable words;
    IStaking public immutable staking;

    uint8 public maxLevel; // stages above full-UPPERCASE (Gilded 1–4 + Holographic = 5)
    uint256 public prestigeFee; // BASE $WORD fee: the Gilded 1 attempt; level L pays prestigeFee × (L + 1)
    uint256 public snackCost; // $WORD burned per attempt (100% burn)
    address public signer; // backend outcome signer (shared superHen model)

    struct PrestigeCommit {
        uint256 tokenId;
        address owner;
        bool revealed;
        uint32 pityAtCommit;
        /// @dev The word's stage when the attempt was paid for (it aims at `level + 1`). The signer
        ///      draws at this stage's odds; the stage can't move before reveal (one open attempt per
        ///      word, and only this attempt's reveal bumps it), so it's the stage the fee priced.
        uint8 level;
    }

    mapping(uint256 tokenId => uint32) public prestigePity;
    /// @notice One unrevealed ascension per Word, for the same reason as `Rolls.rollOpen`: pity is
    ///         snapshotted at commit and reset only by a success reveal the owner controls, so open
    ///         attempts in parallel would let an owner bank signed successes at the capped odds.
    mapping(uint256 tokenId => bool) public attemptOpen;
    PrestigeCommit[] public commits;

    event PrestigeCommitted(uint256 indexed commitId, uint256 indexed tokenId, address indexed owner, uint32 pity);
    event PrestigeSucceeded(uint256 indexed commitId, uint256 indexed tokenId, uint8 newLevel);
    event PrestigeFailed(uint256 indexed commitId, uint256 indexed tokenId, uint32 pity);
    event ParamsSet(uint8 maxLevel, uint256 prestigeFee, uint256 snackCost);
    event SignerSet(address signer);

    error NotBeneficialOwner();
    error NotFullyRaised();
    error MaxLevel();
    error BadCommit();
    error AlreadyRevealed();
    error BadSignature();
    error ZeroAddress();
    error AttemptOpen();

    constructor(
        IERC20 _word,
        IFeeRouter _feeRouter,
        IWords _words,
        IStaking _staking,
        uint8 _maxLevel,
        uint256 _prestigeFee,
        uint256 _snackCost,
        address _signer
    ) Ownable(msg.sender) FeeCollector(_word, _feeRouter) {
        words = _words;
        staking = _staking;
        maxLevel = _maxLevel;
        prestigeFee = _prestigeFee;
        snackCost = _snackCost;
        signer = _signer;
    }

    /// @notice Begin an ascension attempt on a full-UPPERCASE Word you stake, or one whose staker
    ///         named you its caretaker (Staking.setCaretaker).
    /// @param maxFee The most the caller agreed to pay in all: the stage's fee plus the snack, as it was
    ///        shown (decisions.md #116). A price the keeper raised since reverts `PriceAboveMax`.
    function commitPrestige(uint256 tokenId, uint256 maxFee) external nonReentrant returns (uint256 commitId) {
        address bo = staking.beneficialOwner(tokenId);
        // The staker ascends, or a wallet it named as caretaker on Staking. An unstaked Word has no
        // staker (address(0)), and nobody can be address(0)'s caretaker, so it still reverts.
        if (bo != msg.sender && !staking.isCaretaker(bo, msg.sender)) revert NotBeneficialOwner();
        if (words.caseOf(tokenId) != CaseState.Uppercase) revert NotFullyRaised();
        uint8 level = words.prestigeLevel(tokenId);
        if (level >= maxLevel) revert MaxLevel();
        if (attemptOpen[tokenId]) revert AttemptOpen(); // finish (reveal) the open attempt first
        attemptOpen[tokenId] = true;

        uint256 fee = stageFee(level);
        uint256 snack = snackCost;
        _atMost(fee + snack, maxFee);
        _collect(msg.sender, fee, FeeSource.PRESTIGE);
        _collect(msg.sender, snack, FeeSource.SNACK); // the burned snack

        uint32 p = prestigePity[tokenId];
        commitId = commits.length;
        // The commit names the STAKER, not the caller: reveal re-checks beneficialOwner == owner, so a
        // caretaker's commit naming itself would turn every signed success into a paid no-op.
        commits.push(PrestigeCommit({tokenId: tokenId, owner: bo, revealed: false, pityAtCommit: p, level: level}));
        emit PrestigeCommitted(commitId, tokenId, bo, p);
    }

    /// @notice Resolve an ascension with the backend's signed outcome.
    function reveal(uint256 commitId, bool success, bytes calldata sig) external nonReentrant {
        PrestigeCommit storage c = commits[commitId];
        if (c.owner == address(0)) revert BadCommit();
        if (c.revealed) revert AlreadyRevealed();

        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(this), block.chainid, commitId, c.tokenId, c.owner, success))
        );
        if (ECDSA.recover(digest, sig) != signer) revert BadSignature();

        c.revealed = true;
        attemptOpen[c.tokenId] = false; // every outcome below resolves the open attempt
        // Re-validate eligibility AT REVEAL, not just at commit: a parallel commit may have already
        // reached maxLevel, or the word may have been unstaked/transferred since commit. Only ascend
        // if still eligible — otherwise consume the commit as a no-op (never push past maxLevel and
        // never ascend an unstaked word).
        bool eligible = success && staking.beneficialOwner(c.tokenId) == c.owner
            && words.caseOf(c.tokenId) == CaseState.Uppercase && words.prestigeLevel(c.tokenId) < maxLevel;
        if (eligible) {
            words.bumpPrestige(c.tokenId);
            prestigePity[c.tokenId] = 0;
            emit PrestigeSucceeded(commitId, c.tokenId, words.prestigeLevel(c.tokenId));
        } else if (success) {
            emit PrestigeFailed(commitId, c.tokenId, prestigePity[c.tokenId]); // signed success, but no longer eligible
        } else {
            uint32 p = prestigePity[c.tokenId] + 1; // failure never touches the asset
            prestigePity[c.tokenId] = p;
            emit PrestigeFailed(commitId, c.tokenId, p);
        }
    }

    function commitCount() external view returns (uint256) {
        return commits.length;
    }

    /// @notice The $WORD fee for an attempt from `level` (the word's current stage): the base fee times
    ///         the stage the attempt aims at. Gilded 1 = 1×, Gilded 2 = 2×, … Holographic = 5×.
    function stageFee(uint8 level) public view returns (uint256) {
        return prestigeFee * (uint256(level) + 1);
    }

    function setParams(uint8 _maxLevel, uint256 _prestigeFee, uint256 _snackCost) external onlyOwner {
        maxLevel = _maxLevel;
        // The owner's price starts the next window of the keeper's daily band (decisions.md #116).
        if (_prestigeFee != prestigeFee) _resetRepegDay("prestigeFee");
        if (_snackCost != snackCost) _resetRepegDay("snackCost");
        prestigeFee = _prestigeFee;
        snackCost = _snackCost;
        emit ParamsSet(_maxLevel, _prestigeFee, _snackCost);
    }

    function setSigner(address _signer) external onlyOwner {
        if (_signer == address(0)) revert ZeroAddress();
        signer = _signer;
        emit SignerSet(_signer);
    }

    // --- repeg (price keeper) ---------------------------------------------------------------------

    /// @notice Keeper-driven clamped repeg of the prestige fee + snack cost ONLY; maxLevel is re-passed
    ///         unchanged into the existing ParamsSet event (the keeper can't touch governance args).
    function repegFees(uint256 prestigeFee_, uint256 snackCost_) external onlyPriceKeeper repegRateLimited {
        bool changed;
        uint256 oldFee = prestigeFee;
        if (_clampRepeg("prestigeFee", oldFee, prestigeFee_)) {
            prestigeFee = prestigeFee_;
            emit Repegged("prestigeFee", oldFee, prestigeFee_);
            changed = true;
        }
        uint256 oldSnack = snackCost;
        if (_clampRepeg("snackCost", oldSnack, snackCost_)) {
            snackCost = snackCost_;
            emit Repegged("snackCost", oldSnack, snackCost_);
            changed = true;
        }
        if (changed) emit ParamsSet(maxLevel, prestigeFee, snackCost);
    }

    function setPriceKeeper(address keeper) external onlyOwner {
        _setPriceKeeper(keeper);
    }

    function setMaxMoveBps(uint16 bps) external onlyOwner {
        _setMaxMoveBps(bps);
    }
}
