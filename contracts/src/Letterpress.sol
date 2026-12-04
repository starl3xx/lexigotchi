// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ERC1155Holder} from "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ILetters} from "./interfaces/ILetters.sol";
import {IFeeRouter, FeeSource} from "./interfaces/IFeeRouter.sol";
import {FeeCollector} from "./FeeCollector.sol";

/// @notice Minimal view of `Letters` needed by `Letterpress`: the forge hook plus live pack price
///         and Grail reserve caps/counts.
interface ILetterpressLetters is ILetters {
    function packPrice() external view returns (uint256);
    function forgeCaps() external view returns (uint32[26] memory);
    function forgeMinted(uint256 index) external view returns (uint32);
}

/**
 * @title Letterpress
 * @notice Recurring weekend rare-letter press: players burn any 5 loose lowercase letters plus a
 *         $WORD fee pegged to `Letters.packPrice()` (default 2x pack = $2.00) to press 1 guaranteed
 *         Grail letter (v, z, x, j, or q) drawn proportionally from `Letters.forgeCap`.
 *
 *         - **Weekend event cadence:** By default opens automatically every weekend for 48 hours
 *           (Saturday 00:00 UTC to Monday 00:00 UTC), capped at 2 presses per profile per weekend
 *           (linked wallets share one `fid` allowance via server voucher). The owner can adjust the
 *           duration, toggle recurring mode, open/extend an override window (for trials or special
 *           events), or set an optional per-window global batch cap (`windowCap`, 0 = unlimited).
 *         - **Commit -> server auto-reveal with letter escrow:** `commitPress` escrows the 5
 *           lowercase letters into this contract, collects and routes the $WORD fee straight to
 *           `FeeRouter` (`FeeSource.FORGE`), and reserves 1 slot against the remaining Grail pool.
 *           `revealPress` (permissionless with signer signature, relayed by the server ~2s later)
 *           calls `Letters.forge(address(this), ...)` and forwards the minted Grail to the player.
 *           Escrowing at commit defeats both cherry-picking and mid-reveal letter transfers; if a
 *           commit ever goes unrevealed past `REFUND_DELAY` (1 hour), the player can reclaim all 5
 *           letters via `recoverUnrevealed`.
 *         - **One-shot `Letters.setForger` compatibility (decisions.md #95):** Every operational
 *           lever (price multiple, schedule, override window, per-profile cap, optional batch cap,
 *           signer, pause) is owner-configurable without replacing this contract.
 */
contract Letterpress is Ownable2Step, Pausable, ReentrancyGuard, FeeCollector, ERC1155Holder {
    /// @dev Domain-separation tags for commit vouchers and reveal signatures.
    bytes32 internal constant KIND_COMMIT = keccak256("LETTERPRESS_COMMIT");
    bytes32 internal constant KIND_REVEAL = keccak256("LETTERPRESS_REVEAL");

    /// @notice Saturday 1970-01-03 00:00:00 UTC — anchor for recurring Sat 00:00 UTC weekend windows.
    uint64 public constant WEEKEND_EPOCH = 2 days;
    uint32 public constant WEEK_SECS = 7 days;
    uint32 public constant DEFAULT_WINDOW_DURATION = 48 hours;
    uint32 public constant REFUND_DELAY = 1 hours;
    uint32 public constant OVERRIDE_ID_BASE = 1_000_000;
    uint32 public constant BPS_DENOM = 10_000;
    uint32 public constant MAX_PRICE_MULTIPLE_BPS = 100_000; // 10x pack price upper sanity bound

    struct PressCommit {
        address buyer;
        uint256 fid;
        uint32 windowId;
        uint64 committedAt;
        uint8[5] burnIndexes;
        bool revealed;
        bool refunded;
    }

    ILetterpressLetters public immutable letters;
    address public signer;

    /// @notice Press price as a multiple of `Letters.packPrice()` in bps (20_000 = 2.0x = $2.00).
    uint32 public priceMultipleBps = 20_000;
    /// @notice Whether the recurring Sat 00:00 UTC weekend window opens automatically.
    bool public recurringEnabled = true;
    /// @notice Length of each recurring weekend window (default 48h -> Mon 00:00 UTC).
    uint32 public windowDuration = DEFAULT_WINDOW_DURATION;
    /// @notice Max presses per profile (`fid`) in any single window (default 2).
    uint8 public maxPerProfile = 2;
    /// @notice Optional global press cap per window (0 = unlimited against the remaining Grail pool).
    uint32 public windowCap = 0;

    /// @notice Optional owner-scheduled override window (for trials, extensions, or special events).
    uint32 public overrideWindowId;
    uint64 public overrideOpensAt;
    uint64 public overrideClosesAt;
    uint32 public overrideSeq;

    /// @notice Unrevealed commits currently reserving slots from `Letters.forgeCap`.
    uint32 public pendingPresses;

    /// @notice Per-profile usage in a given window (`fid` shared across all linked wallets).
    mapping(uint32 windowId => mapping(uint256 fid => uint8 used)) public windowUsed;
    /// @notice Total presses committed globally in a given window.
    mapping(uint32 windowId => uint32 count) public windowCount;
    /// @notice Active (unrevealed, unrefunded) commit id + 1 for a buyer, or 0 if none.
    mapping(address buyer => uint256) public pendingCommitOf;

    PressCommit[] internal _commits;

    event PressCommitted(
        uint256 indexed commitId,
        address indexed buyer,
        uint256 indexed fid,
        uint32 windowId,
        uint8[5] burnIndexes,
        uint256 price
    );
    event PressRevealed(uint256 indexed commitId, address indexed buyer, uint32 indexed windowId, uint8 mintIndex);
    event PressRefunded(uint256 indexed commitId, address indexed buyer);
    event SignerSet(address signer);
    event PriceMultipleSet(uint32 bps);
    event ScheduleSet(bool recurringEnabled, uint32 windowDuration);
    event LimitsSet(uint8 maxPerProfile, uint32 windowCap);
    event OverrideWindowSet(uint32 indexed windowId, uint64 opensAt, uint64 closesAt);

    error ZeroAddress();
    error BadLetter();
    error BadPriceMultiple();
    error BadSchedule();
    error BadOverrideWindow();
    error ZeroPrice();
    error WindowClosed();
    error AllowanceExpired();
    error AllowanceUsed();
    error WindowSoldOut();
    error PoolEmpty();
    error BadCommit();
    error AlreadySettled();
    error BadSignature();
    error NotBuyer();
    error RefundTooSoon();
    error PendingCommitExists();

    constructor(
        IERC20 _word,
        IFeeRouter _feeRouter,
        ILetterpressLetters _letters,
        address _signer,
        address initialOwner
    ) Ownable(initialOwner) FeeCollector(_word, _feeRouter) {
        if (address(_word) == address(0) || address(_feeRouter) == address(0) || address(_letters) == address(0)) {
            revert ZeroAddress();
        }
        if (_signer == address(0)) revert ZeroAddress();
        letters = _letters;
        signer = _signer;
    }

    // --- views ------------------------------------------------------------------------------------

    /// @notice Current $WORD fee per press, derived live from `Letters.packPrice()`.
    function pressPrice() public view returns (uint256) {
        return Math.mulDiv(letters.packPrice(), priceMultipleBps, BPS_DENOM);
    }

    /// @notice Total Grail letters still available to commit (remaining `forgeCap` minus pending).
    function remainingPool() public view returns (uint256 rem) {
        uint32[26] memory caps = letters.forgeCaps();
        uint256 total;
        for (uint256 i; i < 26; ++i) {
            uint256 cap_ = caps[i];
            uint256 minted_ = letters.forgeMinted(i);
            if (cap_ > minted_) total += cap_ - minted_;
        }
        rem = total > pendingPresses ? total - pendingPresses : 0;
    }

    /// @notice Single-call snapshot of all 26 forge caps, minted counts, and pending reservations.
    function poolCounts() external view returns (uint32[26] memory caps, uint32[26] memory minted, uint32 pending) {
        caps = letters.forgeCaps();
        for (uint256 i; i < 26; ++i) {
            minted[i] = letters.forgeMinted(i);
        }
        pending = pendingPresses;
    }

    /// @notice Current or next Letterpress window at `block.timestamp`.
    ///         When `open` is true, `(windowId, opensAt, closesAt)` describes the active window.
    ///         When `open` is false, it describes the next upcoming window (or zeroes if none).
    function windowState()
        public
        view
        returns (bool open, uint32 windowId, uint64 opensAt, uint64 closesAt)
    {
        return windowStateAt(uint64(block.timestamp));
    }

    /// @notice Pure schedule evaluation at any timestamp `ts` (ignoring only `paused()` if false).
    function windowStateAt(uint64 ts)
        public
        view
        returns (bool open, uint32 windowId, uint64 opensAt, uint64 closesAt)
    {
        bool isPaused = paused();

        // 1. Active override window takes precedence over recurring schedule.
        if (overrideClosesAt > overrideOpensAt && ts >= overrideOpensAt && ts < overrideClosesAt) {
            return (!isPaused, overrideWindowId, overrideOpensAt, overrideClosesAt);
        }

        // 2. Recurring weekly window anchored at Saturday 00:00 UTC.
        uint32 nextRecId;
        uint64 nextRecOpen;
        uint64 nextRecClose;
        if (recurringEnabled && windowDuration > 0 && ts >= WEEKEND_EPOCH) {
            uint256 since = uint256(ts) - WEEKEND_EPOCH;
            uint256 weekIdx = since / WEEK_SECS;
            uint64 curOpen = uint64(WEEKEND_EPOCH + weekIdx * WEEK_SECS);
            uint64 curClose = curOpen + windowDuration;
            uint32 curId = uint32(weekIdx + 1);
            if (ts < curClose) {
                if (!isPaused) return (true, curId, curOpen, curClose);
                // While paused inside an open window, report the current window as closed.
                return (false, curId, curOpen, curClose);
            }
            nextRecId = curId + 1;
            nextRecOpen = curOpen + WEEK_SECS;
            nextRecClose = nextRecOpen + windowDuration;
        }

        // 3. Closed: return whichever upcoming window opens sooner (future override vs next Saturday).
        bool hasFutureOverride = overrideClosesAt > overrideOpensAt && overrideOpensAt > ts;
        if (hasFutureOverride && (nextRecOpen == 0 || overrideOpensAt <= nextRecOpen)) {
            return (false, overrideWindowId, overrideOpensAt, overrideClosesAt);
        }
        return (false, nextRecId, nextRecOpen, nextRecClose);
    }

    function commitCount() external view returns (uint256) {
        return _commits.length;
    }

    function getCommit(uint256 commitId) external view returns (PressCommit memory) {
        if (commitId >= _commits.length) revert BadCommit();
        return _commits[commitId];
    }

    // --- press (commit -> reveal) -----------------------------------------------------------------

    /**
     * @notice Commit 5 loose lowercase letters and the $WORD fee to press 1 guaranteed Grail.
     *         The 5 letters are escrowed in this contract until `revealPress` burns them and
     *         forwards the newly pressed Grail to the caller.
     * @param burnIndexes Five lowercase letter indices (0..25), duplicates allowed.
     * @param fid         Profile id bound by the server voucher (shared across linked wallets).
     * @param deadline    Voucher expiry timestamp (unix seconds).
     * @param sig         Signer EIP-191 signature authorizing `(buyer, fid, windowId, deadline)`.
     * @param maxPrice    Max $WORD fee the caller agreed to pay (slippage guard).
     */
    function commitPress(
        uint8[5] calldata burnIndexes,
        uint256 fid,
        uint256 deadline,
        bytes calldata sig,
        uint256 maxPrice
    ) external whenNotPaused nonReentrant returns (uint256 commitId) {
        (bool open, uint32 winId, , ) = windowState();
        if (!open) revert WindowClosed();

        for (uint256 k; k < 5; ++k) {
            if (burnIndexes[k] > 25) revert BadLetter();
        }

        if (pendingCommitOf[msg.sender] != 0) revert PendingCommitExists();

        uint8 used = windowUsed[winId][fid];
        if (maxPerProfile == 0 || used >= maxPerProfile) revert AllowanceUsed();
        _verifyCommit(msg.sender, fid, winId, used, deadline, sig);

        if (windowCap > 0 && windowCount[winId] >= windowCap) revert WindowSoldOut();
        if (remainingPool() == 0) revert PoolEmpty();

        uint256 price = pressPrice();
        if (price == 0) revert ZeroPrice();
        _atMost(price, maxPrice);

        // Effects before interactions
        windowUsed[winId][fid] += 1;
        windowCount[winId] += 1;
        pendingPresses += 1;

        commitId = _commits.length;
        pendingCommitOf[msg.sender] = commitId + 1;
        _commits.push(
            PressCommit({
                buyer: msg.sender,
                fid: fid,
                windowId: winId,
                committedAt: uint64(block.timestamp),
                burnIndexes: burnIndexes,
                revealed: false,
                refunded: false
            })
        );

        // Interactions: route $WORD fee straight to FeeRouter and escrow the 5 lowercase letters.
        _collect(msg.sender, price, FeeSource.FORGE);
        _transferFive(msg.sender, address(this), burnIndexes);

        emit PressCommitted(commitId, msg.sender, fid, winId, burnIndexes, price);
    }

    /**
     * @notice Reveal a committed press using the server signer's weighted Grail draw.
     *         Permissionless so either the auto-relayer or the player can settle it, even after
     *         the weekend window closes or the contract is paused.
     */
    function revealPress(uint256 commitId, uint8 mintIndex, bytes calldata sig) external nonReentrant {
        if (commitId >= _commits.length) revert BadCommit();
        PressCommit storage c = _commits[commitId];
        if (c.revealed || c.refunded) revert AlreadySettled();
        if (mintIndex > 25) revert BadLetter();

        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(this), block.chainid, KIND_REVEAL, commitId, c.buyer, mintIndex))
        );
        if (ECDSA.recover(digest, sig) != signer) revert BadSignature();

        c.revealed = true;
        pendingPresses -= 1;
        pendingCommitOf[c.buyer] = 0;

        uint8[5] memory burns = c.burnIndexes;
        address buyer = c.buyer;
        letters.forge(address(this), burns, mintIndex);
        letters.safeTransferFrom(address(this), buyer, mintIndex, 1, "");

        emit PressRevealed(commitId, buyer, c.windowId, mintIndex);
    }

    /**
     * @notice Safety hatch: if a commit goes unrevealed past `REFUND_DELAY` (1 hour), the buyer
     *         can reclaim their 5 escrowed lowercase letters so NFTs can never be trapped.
     */
    function recoverUnrevealed(uint256 commitId) external nonReentrant {
        if (commitId >= _commits.length) revert BadCommit();
        PressCommit storage c = _commits[commitId];
        if (c.buyer != msg.sender) revert NotBuyer();
        if (c.revealed || c.refunded) revert AlreadySettled();
        if (block.timestamp < uint256(c.committedAt) + REFUND_DELAY) revert RefundTooSoon();

        c.refunded = true;
        pendingPresses -= 1;
        pendingCommitOf[c.buyer] = 0;

        uint8[5] memory burns = c.burnIndexes;
        _transferFive(address(this), c.buyer, burns);

        emit PressRefunded(commitId, c.buyer);
    }

    function _verifyCommit(
        address buyer,
        uint256 fid,
        uint32 winId,
        uint8 used,
        uint256 deadline,
        bytes calldata sig
    ) internal view {
        if (block.timestamp > deadline) revert AllowanceExpired();
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(this), block.chainid, KIND_COMMIT, buyer, fid, winId, used, deadline))
        );
        if (ECDSA.recover(digest, sig) != signer) revert BadSignature();
    }

    /// @dev Compact 5 letter indexes (duplicates allowed) into a single ERC-1155 batch transfer.
    function _transferFive(address from, address to, uint8[5] memory indexes) internal {
        uint256[5] memory uniqIds;
        uint256[5] memory uniqAmts;
        uint256 n;
        for (uint256 k; k < 5; ++k) {
            uint256 id = indexes[k];
            bool found;
            for (uint256 j; j < n; ++j) {
                if (uniqIds[j] == id) {
                    uniqAmts[j] += 1;
                    found = true;
                    break;
                }
            }
            if (!found) {
                uniqIds[n] = id;
                uniqAmts[n] = 1;
                n += 1;
            }
        }
        uint256[] memory ids = new uint256[](n);
        uint256[] memory amts = new uint256[](n);
        for (uint256 j; j < n; ++j) {
            ids[j] = uniqIds[j];
            amts[j] = uniqAmts[j];
        }
        letters.safeBatchTransferFrom(from, to, ids, amts, "");
    }

    // --- owner config -----------------------------------------------------------------------------

    function setSigner(address _signer) external onlyOwner {
        if (_signer == address(0)) revert ZeroAddress();
        signer = _signer;
        emit SignerSet(_signer);
    }

    function setPriceMultipleBps(uint32 bps) external onlyOwner {
        if (bps == 0 || bps > MAX_PRICE_MULTIPLE_BPS) revert BadPriceMultiple();
        priceMultipleBps = bps;
        emit PriceMultipleSet(bps);
    }

    function setSchedule(bool recurring, uint32 durationSecs) external onlyOwner {
        if (recurring && (durationSecs == 0 || durationSecs > WEEK_SECS)) revert BadSchedule();
        recurringEnabled = recurring;
        windowDuration = durationSecs;
        emit ScheduleSet(recurring, durationSecs);
    }

    function setLimits(uint8 _maxPerProfile, uint32 _windowCap) external onlyOwner {
        maxPerProfile = _maxPerProfile;
        windowCap = _windowCap;
        emit LimitsSet(_maxPerProfile, _windowCap);
    }

    /**
     * @notice Schedule, extend, or clear an override window (for trials or special events).
     *         Pass `(0, 0, 0)` to clear. Pass `id == 0` to auto-assign a fresh override window id;
     *         pass an existing `windowId` to extend it without resetting per-profile usage.
     */
    function setOverrideWindow(uint64 opensAt, uint64 closesAt, uint32 id) external onlyOwner {
        if (opensAt == 0 && closesAt == 0) {
            overrideWindowId = 0;
            overrideOpensAt = 0;
            overrideClosesAt = 0;
            emit OverrideWindowSet(0, 0, 0);
            return;
        }
        if (closesAt <= opensAt) revert BadOverrideWindow();
        uint32 wid = id;
        if (wid == 0) {
            overrideSeq += 1;
            wid = OVERRIDE_ID_BASE + overrideSeq;
        }
        overrideWindowId = wid;
        overrideOpensAt = opensAt;
        overrideClosesAt = closesAt;
        emit OverrideWindowSet(wid, opensAt, closesAt);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }
}
