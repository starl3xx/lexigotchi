// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {ILetters} from "./interfaces/ILetters.sol";
import {IWords} from "./interfaces/IWords.sol";
import {IStaking} from "./interfaces/IStaking.sol";
import {IFeeRouter, FeeSource} from "./interfaces/IFeeRouter.sol";
import {FeeCollector} from "./FeeCollector.sol";
import {RepegKeeper} from "./RepegKeeper.sol";

/**
 * @title Rolls
 * @notice Upgrade rolls (lowercase → UPPERCASE), the EGGS "Commit To Level Up → Level Up" pattern:
 *         the fee is taken at commit; the outcome is resolved at a backend-signed reveal (the
 *         `superHen` model). A FAILURE is an explicit no-op event — the asset is never burned or
 *         downgraded (hard compliance rule, v0.2 §6). Odds are 40% base, +15pp per consecutive fail
 *         on that (owner, letter), cap 85%, reset on success (decisions.md #19) — the pity curve the
 *         backend signer applies when it decides the outcome. The odds live off-chain (params.ts);
 *         this contract only keeps the pity streak.
 *
 *         PITY KEYS ON THE BENEFICIAL OWNER, NEVER THE 1155 HOLDER. When a letter is escrowed inside
 *         a Word, the 1155 is held by `Words` (and, when staked, the Word NFT is held by `Staking`).
 *         Keying pity on the token holder would collapse every player's escrowed-letter pity onto a
 *         single shared counter — pump it cheap, harvest near-cap upgrades on anyone's word. So pity
 *         is keyed on `(beneficialOwner, letterIndex)`, where the beneficial owner is resolved
 *         through staking custody back to the human (see PATTERN.md property #5).
 *
 *         Every commit takes the most its caller agreed to pay per letter (`maxPrice`, decisions.md
 *         #116): a `rollPrice` the keeper raised after the caller read it reverts `PriceAboveMax`.
 */
contract Rolls is Ownable2Step, ReentrancyGuard, FeeCollector, RepegKeeper {
    uint8 internal constant KIND_LOOSE = 0;
    uint8 internal constant KIND_WORD = 1;

    struct RollCommit {
        address owner; // beneficial owner (pity subject)
        uint8 letterIndex;
        uint8 kind;
        uint8 pos; // escrow position for KIND_WORD
        bool revealed;
        uint32 pityAtCommit;
        // For KIND_WORD: the Word's `Words.claimedAt` at commit, cut to 32 bits (good to the year 2106).
        // It fits the first slot's last four bytes. A reveal raises the letter only while the Word is
        // still that same claim: dissolved and claimed again (by anyone) is a new Word, and a signed
        // success meant for the old one must not raise the new claim's letter (decisions.md #116). A
        // plain transfer keeps the claim, so a success still raises the letter for whoever holds the
        // Word at the reveal, and resets the roller's pity: only the roller loses, and decisions.md
        // #116 accepts it (the fourteenth audit pass).
        uint32 claimedAt;
        uint256 tokenId; // for KIND_WORD
    }

    ILetters public immutable letters;
    IWords public immutable words;
    IStaking public staking; // resolves beneficial owner of a staked Word (set post-deploy)
    /// @notice True once the owner has called `lockStaking`: from then on `staking` can never change
    ///         (decisions.md #95). It says who holds a staked word and who may roll its letters.
    bool public stakingLocked;

    uint256 public rollPrice; // $WORD
    address public signer; // backend outcome signer (the "superHen")

    mapping(bytes32 pityKey => uint32 streak) public pity; // keccak(owner, letterIndex)
    /// @notice One unrevealed roll per (owner, letter). Pity is snapshotted at commit and reset only by
    ///         a success REVEAL, which the committer controls; with several commits open at once, a
    ///         player could reveal the failures, hold the signed successes back, and keep every later
    ///         roll at the 85% cap. Forcing each roll to resolve before the next one snapshots pity
    ///         keeps the curve honest. The reveal is permissionless, so a stuck roll is never a trap.
    mapping(bytes32 pityKey => bool) public rollOpen;
    /// @dev Read through `commits(id)`, which returns the seven values the public getter always did:
    ///      the app and the relayer decode exactly that shape, on every network.
    RollCommit[] internal _commits;

    event RollCommitted(uint256 indexed commitId, address indexed owner, uint8 letterIndex, uint8 kind, uint32 pity);
    event RollSucceeded(uint256 indexed commitId, address indexed owner, uint8 letterIndex);
    event RollFailed(uint256 indexed commitId, address indexed owner, uint8 letterIndex, uint32 pity);
    event RollPriceSet(uint256 price);
    event SignerSet(address signer);
    event StakingSet(address staking);
    event StakingLocked();

    error NoSuchLetter();
    error NotBeneficialOwner();
    error AlreadyRaised();
    error BadCommit();
    error AlreadyRevealed();
    error BadSignature();
    error ZeroAddress();
    error RollOpen();
    error NoRolls();
    error RoleLocked();
    error RoleNotAContract();

    constructor(
        IERC20 _word,
        IFeeRouter _feeRouter,
        ILetters _letters,
        IWords _words,
        uint256 _rollPrice,
        address _signer
    ) Ownable(msg.sender) FeeCollector(_word, _feeRouter) {
        letters = _letters;
        words = _words;
        rollPrice = _rollPrice;
        signer = _signer;
    }

    // --- commit -----------------------------------------------------------------------------------

    /// @notice Roll a loose lowercase letter you hold toward its uppercase counterpart.
    /// @param maxPrice The most the caller agreed to pay: the `rollPrice` it was shown.
    function commitLooseRoll(uint8 letterIndex, uint256 maxPrice) external nonReentrant returns (uint256 commitId) {
        if (letterIndex > 25 || letters.balanceOf(msg.sender, letterIndex) == 0) revert NoSuchLetter();
        uint256 price = rollPrice;
        _atMost(price, maxPrice);
        _collect(msg.sender, price, FeeSource.ROLL);
        commitId = _commit(msg.sender, letterIndex, KIND_LOOSE, 0, 0, 0);
    }

    /// @notice Roll several loose lowercase letters you hold, in one transaction (decisions.md #94:
    ///         a "round"). It is exactly one `commitLooseRoll` per letter, in the order given: each
    ///         letter pays the full `rollPrice` (taken in one transfer, routed as ROLL like a single
    ///         roll), gets its own commit id (consecutive, from `firstId`), snapshots its OWN pity,
    ///         and is revealed on its own. So a round never changes a letter's odds; several letters
    ///         raised at once is only the product of their separate chances.
    ///
    ///         One letter at most once per round: `_commit` reverts `RollOpen` on a repeat, because
    ///         the first commit opened that letter's roll. That is the same rule as a single roll
    ///         (two open rolls on one letter would share a pity snapshot and let a player bank
    ///         signed successes), and it caps a round at 26 letters without a separate limit. A
    ///         letter with an unfinished roll reverts the same way: finish (reveal) it first.
    /// @param maxPrice The most the caller agreed to pay PER LETTER: the `rollPrice` it was shown.
    function commitLooseRolls(uint8[] calldata letterIndexes, uint256 maxPrice)
        external
        nonReentrant
        returns (uint256 firstId)
    {
        uint256 n = letterIndexes.length;
        if (n == 0) revert NoRolls();
        for (uint256 i; i < n; ++i) {
            uint8 li = letterIndexes[i];
            if (li > 25 || letters.balanceOf(msg.sender, li) == 0) revert NoSuchLetter();
        }
        uint256 price = rollPrice;
        _atMost(price, maxPrice);
        _collect(msg.sender, price * n, FeeSource.ROLL);
        firstId = _commits.length;
        for (uint256 i; i < n; ++i) {
            _commit(msg.sender, letterIndexes[i], KIND_LOOSE, 0, 0, 0);
        }
    }

    /// @notice Roll the `pos`-th escrowed letter of a Word you beneficially own, or of a staked Word
    ///         whose staker named you its caretaker (Staking.setCaretaker).
    /// @param maxPrice The most the caller agreed to pay: the `rollPrice` it was shown.
    function commitWordRoll(uint256 tokenId, uint8 pos, uint256 maxPrice)
        external
        nonReentrant
        returns (uint256 commitId)
    {
        address bo = beneficialOwnerOf(tokenId);
        if (msg.sender != bo) {
            // A caretaker may roll too, but only a STAKED Word (a held Word moves with ordinary
            // approvals instead). The commit and its pity stay keyed on `bo` (below), so a caretaker
            // never opens a second pity streak.
            bool caretaker = address(staking) != address(0) && staking.isStaked(tokenId)
                && staking.isCaretaker(bo, msg.sender);
            if (!caretaker) revert NotBeneficialOwner();
        }
        (uint8 li, bool isUp) = words.escrowLetter(tokenId, pos);
        if (isUp) revert AlreadyRaised();
        uint256 price = rollPrice;
        _atMost(price, maxPrice);
        _collect(msg.sender, price, FeeSource.ROLL);
        commitId = _commit(bo, li, KIND_WORD, pos, uint32(words.claimedAt(tokenId)), tokenId);
    }

    /// @notice Roll several escrowed lowercase letters of one Word, in one transaction (decisions.md #94):
    ///         one ordinary `commitWordRoll` per position, in the order given. Each position pays the full
    ///         `rollPrice` (taken in one transfer, routed as ROLL), gets its own consecutive commit id from
    ///         `firstId`, snapshots its OWN pity, and is revealed on its own.
    ///
    ///         One open roll per `(owner, letter)`: a repeated position or two positions holding the same
    ///         letter revert `RollOpen`, and a position already raised reverts `AlreadyRaised`. A caretaker
    ///         of a staked Word may call it too, paying from `msg.sender` with pity keyed on `bo`.
    /// @param maxPrice The most the caller agreed to pay PER LETTER: the `rollPrice` it was shown.
    function commitWordRolls(uint256 tokenId, uint8[] calldata positions, uint256 maxPrice)
        external
        nonReentrant
        returns (uint256 firstId)
    {
        uint256 n = positions.length;
        if (n == 0) revert NoRolls();
        address bo = beneficialOwnerOf(tokenId);
        if (msg.sender != bo) {
            bool caretaker = address(staking) != address(0) && staking.isStaked(tokenId)
                && staking.isCaretaker(bo, msg.sender);
            if (!caretaker) revert NotBeneficialOwner();
        }
        uint8[] memory letterIndexes = new uint8[](n);
        for (uint256 i; i < n; ++i) {
            (uint8 li, bool isUp) = words.escrowLetter(tokenId, positions[i]);
            if (isUp) revert AlreadyRaised();
            letterIndexes[i] = li;
        }
        _atMost(rollPrice, maxPrice); // read twice, not held: this function is at the stack's limit
        _collect(msg.sender, rollPrice * n, FeeSource.ROLL);
        firstId = _commits.length;
        uint32 claimedAt = uint32(words.claimedAt(tokenId));
        for (uint256 i; i < n; ++i) {
            _commit(bo, letterIndexes[i], KIND_WORD, positions[i], claimedAt, tokenId);
        }
    }

    function _commit(address owner, uint8 letterIndex, uint8 kind, uint8 pos, uint32 claimedAt, uint256 tokenId)
        internal
        returns (uint256 commitId)
    {
        bytes32 key = _pityKey(owner, letterIndex);
        if (rollOpen[key]) revert RollOpen(); // finish (reveal) the open roll on this letter first
        rollOpen[key] = true;
        uint32 p = pity[key];
        commitId = _commits.length;
        _commits.push(
            RollCommit({
                owner: owner,
                letterIndex: letterIndex,
                kind: kind,
                pos: pos,
                revealed: false,
                pityAtCommit: p,
                claimedAt: claimedAt,
                tokenId: tokenId
            })
        );
        emit RollCommitted(commitId, owner, letterIndex, kind, p);
    }

    // --- reveal -----------------------------------------------------------------------------------

    /// @notice Resolve a roll with the backend's signed outcome. `success` is decided by the signer
    ///         using the live pity-adjusted odds (EGGS superHen). The signature is bound to this
    ///         commit id, so it is single-use; the `revealed` flag prevents double resolution.
    function reveal(uint256 commitId, bool success, bytes calldata sig) external nonReentrant {
        RollCommit storage c = _commits[commitId];
        if (c.owner == address(0)) revert BadCommit();
        if (c.revealed) revert AlreadyRevealed();

        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(this), block.chainid, commitId, c.owner, c.letterIndex, success))
        );
        if (ECDSA.recover(digest, sig) != signer) revert BadSignature();

        c.revealed = true;
        bytes32 key = _pityKey(c.owner, c.letterIndex);
        rollOpen[key] = false; // every outcome below resolves the open roll
        // Re-validate at reveal so a stale signed success (the loose letter was spent, the escrow
        // position was already raised, or the word was dissolved since commit, even if it was claimed
        // again) becomes a no-op rather than a revert that would strand the paid fee.
        bool ok = success
            && (
                c.kind == KIND_LOOSE
                    ? letters.balanceOf(c.owner, c.letterIndex) > 0
                    : _wordSlotRaisable(c.tokenId, c.pos, c.claimedAt)
            );
        if (ok) {
            if (c.kind == KIND_LOOSE) {
                letters.upgrade(c.owner, c.letterIndex);
            } else {
                words.applyUpgrade(c.tokenId, c.pos);
            }
            pity[key] = 0;
            emit RollSucceeded(commitId, c.owner, c.letterIndex);
        } else if (success) {
            emit RollFailed(commitId, c.owner, c.letterIndex, pity[key]); // signed success, but no longer applicable
        } else {
            uint32 p = pity[key] + 1; // failure never touches the asset — only the pity streak
            pity[key] = p;
            emit RollFailed(commitId, c.owner, c.letterIndex, p);
        }
    }

    /// @dev True if the escrow position can still be raised: the token exists, it is the SAME claim the
    ///      roll was committed on (a dissolve and a new claim give a new `claimedAt`), and the slot is
    ///      lowercase. Two claims in one block share a timestamp; that needs the first claim, a commit,
    ///      a dissolve, and a new claim of the same word all in one block, and is accepted (decisions.md
    ///      #116). The holder is not checked: a plain transfer keeps the claim (see `Commit.claimedAt`).
    function _wordSlotRaisable(uint256 tokenId, uint8 pos, uint32 claimedAt) internal view returns (bool) {
        if (!words.exists(tokenId)) return false;
        if (uint32(words.claimedAt(tokenId)) != claimedAt) return false;
        (, bool isUp) = words.escrowLetter(tokenId, pos);
        return !isUp;
    }

    // --- views ------------------------------------------------------------------------------------

    /// @notice The human behind a token, resolving through staking custody.
    function beneficialOwnerOf(uint256 tokenId) public view returns (address) {
        address o = words.ownerOf(tokenId);
        if (address(staking) != address(0) && o == address(staking)) {
            return staking.beneficialOwner(tokenId);
        }
        return o;
    }

    /// @notice True while `owner` has an unrevealed roll on `letterIndex` (a new one would revert).
    function hasOpenRoll(address owner, uint8 letterIndex) external view returns (bool) {
        return rollOpen[_pityKey(owner, letterIndex)];
    }

    function pityOf(address owner, uint8 letterIndex) external view returns (uint32) {
        return pity[_pityKey(owner, letterIndex)];
    }

    function commitCount() external view returns (uint256) {
        return _commits.length;
    }

    /// @notice One roll as it was committed: the seven values the public array getter always returned
    ///         (the claim time added by decisions.md #116 is left out, so every reader keeps its shape).
    function commits(uint256 commitId)
        external
        view
        returns (
            address owner,
            uint8 letterIndex,
            uint8 kind,
            uint8 pos,
            bool revealed,
            uint32 pityAtCommit,
            uint256 tokenId
        )
    {
        RollCommit storage c = _commits[commitId];
        return (c.owner, c.letterIndex, c.kind, c.pos, c.revealed, c.pityAtCommit, c.tokenId);
    }

    function _pityKey(address owner, uint8 letterIndex) internal pure returns (bytes32) {
        return keccak256(abi.encode(owner, letterIndex));
    }

    // --- admin ------------------------------------------------------------------------------------

    /// @notice Names the Staking contract Rolls trusts to say who holds a staked word. An address
    ///         with code that isn't the owner, or `address(0)` to unset it (which only stops the
    ///         staked-word paths); never after `lockStaking` (decisions.md #95).
    function setStaking(IStaking _staking) external onlyOwner {
        if (stakingLocked) revert RoleLocked();
        address s = address(_staking);
        if (s != address(0) && (s == owner() || s.code.length == 0)) revert RoleNotAContract();
        staking = _staking;
        emit StakingSet(s);
    }

    /// @notice One-way: `staking` can never change again. The deploy does NOT call it; the owner
    ///         does once Staking is final (the owner, 2026-12-01: "add a lock, use it later"). It
    ///         must be set first, or no staked word's letters could ever be rolled.
    function lockStaking() external onlyOwner {
        if (address(staking) == address(0)) revert ZeroAddress();
        stakingLocked = true;
        emit StakingLocked();
    }

    function setRollPrice(uint256 price) external onlyOwner {
        if (price != rollPrice) _resetRepegDay("rollPrice"); // the owner's price starts the next window
        rollPrice = price;
        emit RollPriceSet(price);
    }

    function setSigner(address _signer) external onlyOwner {
        if (_signer == address(0)) revert ZeroAddress();
        signer = _signer;
        emit SignerSet(_signer);
    }

    // --- repeg (price keeper) ---------------------------------------------------------------------

    /// @notice Keeper-driven clamped repeg of the roll price (the durable-sink fee — primary target).
    function repegRollPrice(uint256 price) external onlyPriceKeeper repegRateLimited {
        uint256 old = rollPrice;
        if (_clampRepeg("rollPrice", old, price)) {
            rollPrice = price;
            emit RollPriceSet(price);
            emit Repegged("rollPrice", old, price);
        }
    }

    function setPriceKeeper(address keeper) external onlyOwner {
        _setPriceKeeper(keeper);
    }

    function setMaxMoveBps(uint16 bps) external onlyOwner {
        _setMaxMoveBps(bps);
    }
}
