// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import {ILetters} from "./interfaces/ILetters.sol";
import {ISwapRouter} from "./interfaces/ISwapRouter.sol";
import {IFeeRouter, FeeSource} from "./interfaces/IFeeRouter.sol";
import {FeeCollector} from "./FeeCollector.sol";
import {RepegKeeper} from "./RepegKeeper.sol";

/**
 * @title Letters
 * @notice The 52-id letter ERC-1155 (lowercase id `i` = `i`, uppercase id `i` = `26+i`).
 *
 *         Mints are 100% lowercase (v0.2 §1.3) and demand-mirrored: the signer draws each letter by
 *         its share of dictionary slots (Appendix A); per-letter supply caps (floor(slots × the demand multiple), constructor args) are
 *         enforced on-chain at reveal. Randomness uses the same EGGS commit→server-signed reveal as
 *         rolls — there is NO expiry window, so a paid commit is always revealable and a fee is never
 *         forfeited, and the buyer cannot grind the draw by selectively aborting an unfavourable one.
 *
 *         Two mint paths (v0.2 §1.2): a discounted DAILY single gated on a Farcaster FID via a
 *         backend-signed allowance (the off-chain Quick-Auth / Sybil gate), and full-price PACKS of
 *         five, anytime. Either path accepts $WORD directly or ETH (auto-swapped to $WORD, v0.2 §4).
 *
 *         Uppercase is never minted directly — only via `upgrade` (a successful roll), which burns a
 *         lowercase and mints its uppercase counterpart, conserving total per-letter supply.
 */
contract Letters is ILetters, ERC1155, ERC2981, Ownable2Step, ReentrancyGuard, FeeCollector, RepegKeeper {
    using SafeERC20 for IERC20;

    uint8 public constant PACK_SIZE = 5;
    /// @notice The collection's name and symbol, as explorers and wallets show them. ERC-1155 has
    ///         no name of its own, so these are plain getters (decisions.md #73; the owner,
    ///         2026-11-28: "Lexigotchi Words / Letters").
    string public constant name = "Lexigotchi Letters";
    string public constant symbol = "LEXILETTER";
    /// @notice Every id this contract mints: 0..25 lowercase, 26..51 UPPERCASE.
    uint256 public constant LETTER_IDS = 52;

    // Voucher KIND tags — bound into the free-mint signer digests so a voucher for one path can never
    // be replayed onto another (or onto the paid daily, whose digest carries no kind field at all).
    uint8 internal constant KIND_FREE_DAILY = 0;
    uint8 internal constant KIND_FREE_PACK = 1;

    struct Commit {
        address buyer;
        uint8 count;
        bool revealed;
    }

    // Letter economy (set at deploy from the canonical dictionary; immutable once deployed).
    uint32[26] public cap; // per-letter supply cap = floor(slots × demandMultiple)
    uint32[26] public mintedEver; // cumulative primary lowercase mints (rolls and forges don't change this)
    /// @notice Separate per-letter supply cap for the post-launch rare-letter Forge (immutable once
    ///         deployed). Non-zero only for the Forge pool letters (e.g. the 5 Grails); never
    ///         overlaps primary `cap`, `mintedEver`, or `unreservedSupply`.
    uint32[26] public forgeCap;
    /// @notice Cumulative lowercase letters minted through `forge` (bounded by `forgeCap`).
    uint32[26] public forgeMinted;
    /// @notice Authorized Forge contract (starts address(0) = Forge disabled at launch). It can be named
    ///         ONCE, as a contract that isn't the owner, and switched off, but never replaced
    ///         (`setForger`; decisions.md #95).
    address public forger;
    /// @notice True once a Forge has been named: `setForger` takes only address(0) after that.
    bool public forgerNamed;
    /// @notice Lowercase letters that can still be sold: Σ(cap − mintedEver) minus the letters already
    ///         promised to unrevealed commits. Every commit path reserves its count here, so a fee is
    ///         never taken for a commit that could not be revealed (a sell-out with commits pending
    ///         would otherwise strand the last buyers' paid commits forever: there is no expiry and no
    ///         refund). Reveal needs no change: minting consumes exactly what the commit reserved.
    uint256 public unreservedSupply;

    uint256 public packPrice; // $WORD, full price (volume loop)
    uint256 public dailyPrice; // $WORD, discounted single (habit loop)

    address public signer; // backend signer: the FID-gated daily allowance + the reveal outcome
    ISwapRouter public swapRouter; // ETH→$WORD auto-swap
    // Contracts allowed to call `upgrade`: Rolls (loose-letter rolls) AND Words (escrowed-letter
    // rolls burn/mint on Words' own escrow balance, so Words must be authorized too).
    mapping(address => bool) public isUpgrader;
    /// @notice True once the deploy has named every upgrader (`lockUpgraders`): from then on an upgrader
    ///         can be removed, never added (decisions.md #95).
    bool public upgradersLocked;

    Commit[] public commits;
    // `dailyUsed` stores (UTC day + 1) of the last daily mint, so the default 0 means "never used"
    // and never collides with day 0. One discounted mint per FID per UTC day.
    mapping(uint256 fid => uint32 lastDailyDayPlusOne) public dailyUsed;
    // Campaign airdrop: one free 5-pack per FID, ever (claim-on-first-open). `freePackOpen` is the
    // owner's kill-switch to close the campaign.
    mapping(uint256 fid => bool claimed) public freePackClaimed;
    bool public freePackOpen = true;
    string internal contractMetadataURI; // ERC-7572 contractURI(): the collection's own metadata (decisions.md #73)

    event Committed(uint256 indexed commitId, address indexed buyer, uint8 count);
    event Revealed(uint256 indexed commitId, address indexed buyer, uint256[] letterIds);
    event DailyMinted(uint256 indexed fid, address indexed buyer, uint32 day);
    event PricesSet(uint256 packPrice, uint256 dailyPrice);
    event SignerSet(address signer);
    event SwapRouterSet(address swapRouter);
    event UpgraderSet(address upgrader, bool allowed);
    event ForgerSet(address indexed forger);
    event UpgradersLocked();
    event Forged(address indexed holder, uint8[5] burned, uint8 minted);
    event FreeDailyMinted(uint256 indexed fid, address indexed buyer, uint256 indexed commitId, uint32 day);
    event FreePackMinted(uint256 indexed fid, address indexed buyer, uint256 indexed commitId, uint256 nonce);
    event FreePackOpenSet(bool open);
    event RoyaltySet(address receiver, uint96 bps);
    /// @notice ERC-7572's update signal: read `contractURI()` again.
    event ContractURIUpdated();

    error NotUpgrader();
    error NotForger();
    error RoleLocked();
    error RoleNotAContract();
    error BadForge();
    error ForgeCapExceeded();
    error BadCommit();
    error BadReveal();
    error AlreadyRevealed();
    error CapExceeded();
    error BadSignature();
    error AllowanceExpired();
    error DailyAlreadyUsed();
    error InsufficientSwapOutput();
    error ZeroAddress();
    error SoldOut();
    error FreePackAlreadyClaimed();
    error FreePackClosed();

    constructor(
        IERC20 _word,
        IFeeRouter _feeRouter,
        uint32[26] memory _cap,
        uint32[26] memory _forgeCap,
        uint256 _packPrice,
        uint256 _dailyPrice,
        address _signer,
        string memory _uri,
        address initialOwner
    ) ERC1155(_uri) Ownable(initialOwner) FeeCollector(_word, _feeRouter) {
        cap = _cap;
        forgeCap = _forgeCap;
        for (uint256 i = 0; i < 26; i++) {
            unreservedSupply += _cap[i];
        }
        packPrice = _packPrice;
        dailyPrice = _dailyPrice;
        signer = _signer;
    }

    // --- mint: pack of five -----------------------------------------------------------------------

    /// @notice Commit + pay for a pack of five (in $WORD). Reveal with the signer's outcome.
    /// @param maxPrice The most the caller agreed to pay: the `packPrice` it was shown (decisions.md #118).
    function commitPack(uint256 maxPrice) external nonReentrant returns (uint256 commitId) {
        uint256 price = packPrice;
        _atMost(price, maxPrice);
        _collect(msg.sender, price, FeeSource.PACK_MINT);
        commitId = _newCommit(msg.sender, PACK_SIZE);
    }

    /// @notice Commit + pay for a pack with ETH (auto-swapped to $WORD; excess $WORD refunded).
    ///         `deadline` bounds how long a pending tx may sit in the mempool before its swap executes:
    ///         `minWordOut` caps the price but not the timing, and unlike the daily ETH path (already
    ///         bounded by its voucher deadline in `_verifyDaily`) this anytime path carries no signature,
    ///         so it needs its own expiry to avoid filling at a stale price after an indefinite delay.
    function commitPackETH(uint256 minWordOut, uint256 deadline)
        external
        payable
        nonReentrant
        returns (uint256 commitId)
    {
        if (block.timestamp > deadline) revert AllowanceExpired();
        uint256 out = swapRouter.swapETHForWord{value: msg.value}(minWordOut, address(this));
        if (out < packPrice) revert InsufficientSwapOutput();
        _routeHeld(packPrice, FeeSource.PACK_MINT);
        uint256 refund = out - packPrice;
        if (refund > 0) word.safeTransfer(msg.sender, refund);
        commitId = _newCommit(msg.sender, PACK_SIZE);
    }

    // --- mint: FID-gated daily single -------------------------------------------------------------

    /// @notice Commit + pay for the discounted daily single. Requires a backend-signed allowance
    ///         proving this FID's Quick-Auth/Sybil gate passed; enforces one mint per FID per UTC day.
    /// @param maxPrice The most the caller agreed to pay: the `dailyPrice` it was shown (decisions.md #118).
    function commitDaily(uint256 fid, uint256 deadline, bytes calldata sig, uint256 maxPrice)
        external
        nonReentrant
        returns (uint256 commitId)
    {
        uint256 price = dailyPrice;
        _atMost(price, maxPrice);
        _verifyDaily(fid, deadline, sig);
        _collect(msg.sender, price, FeeSource.DAILY_MINT);
        commitId = _newCommit(msg.sender, 1);
        emit DailyMinted(fid, msg.sender, uint32(block.timestamp / 1 days));
    }

    /// @notice ETH variant of the daily single.
    function commitDailyETH(uint256 fid, uint256 deadline, bytes calldata sig, uint256 minWordOut)
        external
        payable
        nonReentrant
        returns (uint256 commitId)
    {
        _verifyDaily(fid, deadline, sig);
        uint256 out = swapRouter.swapETHForWord{value: msg.value}(minWordOut, address(this));
        if (out < dailyPrice) revert InsufficientSwapOutput();
        _routeHeld(dailyPrice, FeeSource.DAILY_MINT);
        uint256 refund = out - dailyPrice;
        if (refund > 0) word.safeTransfer(msg.sender, refund);
        commitId = _newCommit(msg.sender, 1);
        emit DailyMinted(fid, msg.sender, uint32(block.timestamp / 1 days));
    }

    function _verifyDaily(uint256 fid, uint256 deadline, bytes calldata sig) internal {
        if (block.timestamp > deadline) revert AllowanceExpired();
        // Bind the UTC day into the digest so one voucher is valid for exactly one day — `dailyUsed`
        // resets at midnight, so without this a deadline that straddles midnight is replayable next day.
        uint32 today = uint32(block.timestamp / 1 days);
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(this), block.chainid, msg.sender, fid, today, deadline))
        );
        if (ECDSA.recover(digest, sig) != signer) revert BadSignature();
        if (dailyUsed[fid] == today + 1) revert DailyAlreadyUsed();
        dailyUsed[fid] = today + 1;
    }

    // --- mint: free campaign vouchers (signer-gated, zero cost) -----------------------------------

    /// @notice Free FID-gated daily single — a signer-authorized zero-cost mint that skips payment
    ///         entirely (no FeeRouter route, zero solvency impact). Shares the one-per-FID-per-UTC-day
    ///         cap with the paid daily (a FID cannot take both the same day). The unchanged `reveal`
    ///         still draws the demand-mirrored, cap-respecting letter — this voucher only authorizes the
    ///         free commit; the draw needs its own signer signature.
    function commitDailyFree(uint256 fid, uint256 deadline, bytes calldata sig)
        external
        nonReentrant
        returns (uint256 commitId)
    {
        _verifyFreeDaily(fid, deadline, sig);
        commitId = _newCommit(msg.sender, 1);
        emit FreeDailyMinted(fid, msg.sender, commitId, uint32(block.timestamp / 1 days));
    }

    /// @notice One-time free 5-pack airdrop (the pre-launch claim-on-first-open campaign). Signer-gated,
    ///         zero cost, once per FID; `nonce` is the campaign/voucher id. The owner can close the
    ///         campaign with `setFreePackOpen`.
    function commitPackFree(uint256 fid, uint256 nonce, uint256 deadline, bytes calldata sig)
        external
        nonReentrant
        returns (uint256 commitId)
    {
        _verifyFreePack(fid, nonce, deadline, sig);
        commitId = _newCommit(msg.sender, PACK_SIZE);
        emit FreePackMinted(fid, msg.sender, commitId, nonce);
    }

    function _verifyFreeDaily(uint256 fid, uint256 deadline, bytes calldata sig) internal {
        if (block.timestamp > deadline) revert AllowanceExpired();
        // Day-bound like the paid daily (see _verifyDaily) so a midnight-straddling voucher can't be
        // replayed the next UTC day after the dailyUsed counter resets.
        uint32 today = uint32(block.timestamp / 1 days);
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(this), block.chainid, KIND_FREE_DAILY, msg.sender, fid, today, deadline))
        );
        if (ECDSA.recover(digest, sig) != signer) revert BadSignature();
        if (dailyUsed[fid] == today + 1) revert DailyAlreadyUsed();
        dailyUsed[fid] = today + 1;
    }

    function _verifyFreePack(uint256 fid, uint256 nonce, uint256 deadline, bytes calldata sig) internal {
        if (!freePackOpen) revert FreePackClosed();
        if (block.timestamp > deadline) revert AllowanceExpired();
        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(this), block.chainid, KIND_FREE_PACK, msg.sender, fid, nonce, deadline))
        );
        if (ECDSA.recover(digest, sig) != signer) revert BadSignature();
        if (freePackClaimed[fid]) revert FreePackAlreadyClaimed();
        freePackClaimed[fid] = true; // checks-effects: set before the commit
    }

    // --- reveal -----------------------------------------------------------------------------------

    /// @notice Reveal a commit, minting its lowercase letters from the signer's fair, demand-mirrored
    ///         draw. The signature is bound to this commit id (single-use); there is no expiry, so a
    ///         paid commit is always revealable. Per-letter caps are enforced here on-chain.
    function reveal(uint256 commitId, uint8[] calldata letterIndexes, bytes calldata sig) external nonReentrant {
        Commit storage c = commits[commitId];
        if (c.buyer == address(0)) revert BadCommit();
        if (c.revealed) revert AlreadyRevealed();
        if (letterIndexes.length != c.count) revert BadReveal();

        bytes32 digest = MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(address(this), block.chainid, commitId, c.buyer, letterIndexes))
        );
        if (ECDSA.recover(digest, sig) != signer) revert BadSignature();

        c.revealed = true;
        uint256[] memory ids = new uint256[](letterIndexes.length);
        for (uint256 k = 0; k < letterIndexes.length; k++) {
            uint8 idx = letterIndexes[k];
            if (idx > 25) revert BadReveal();
            if (mintedEver[idx] >= cap[idx]) revert CapExceeded(); // signer must draw an uncapped letter
            mintedEver[idx] += 1;
            _mint(c.buyer, idx, 1, ""); // lowercase id == alphabet index
            ids[k] = idx;
        }
        emit Revealed(commitId, c.buyer, ids);
    }

    // --- upgrade (rolls only) ---------------------------------------------------------------------

    /// @inheritdoc ILetters
    function upgrade(address holder, uint8 letterIndex) external {
        if (!isUpgrader[msg.sender]) revert NotUpgrader();
        _burn(holder, letterIndex, 1); // burn the lowercase (reverts if the holder lacks it)
        _mint(holder, uint256(letterIndex) + 26, 1, ""); // mint the uppercase counterpart
    }

    // --- forge (post-launch rare-letter forge) ----------------------------------------------------

    /// @inheritdoc ILetters
    /// @dev Burns five lowercase letters (0..25) from `holder` and mints one lowercase letter from
    ///      the separate `forgeCap` pool. Looping `_burn` handles duplicate inputs (e.g. five E's)
    ///      cleanly. Never touches `cap`, `mintedEver`, or `unreservedSupply`.
    function forge(address holder, uint8[5] calldata burnIndexes, uint8 mintIndex) external nonReentrant {
        if (msg.sender != forger) revert NotForger();
        if (holder == address(0) || mintIndex > 25) revert BadForge();
        if (forgeMinted[mintIndex] >= forgeCap[mintIndex]) revert ForgeCapExceeded();
        for (uint256 k = 0; k < 5; k++) {
            uint8 idx = burnIndexes[k];
            if (idx > 25) revert BadForge();
            _burn(holder, idx, 1);
        }
        forgeMinted[mintIndex] += 1;
        _mint(holder, mintIndex, 1, "");
        emit Forged(holder, burnIndexes, mintIndex);
    }

    // --- views / admin ----------------------------------------------------------------------------

    function commitCount() external view returns (uint256) {
        return commits.length;
    }

    function caps() external view returns (uint32[26] memory) {
        return cap;
    }

    function forgeCaps() external view returns (uint32[26] memory) {
        return forgeCap;
    }

    function _newCommit(address buyer, uint8 count) internal returns (uint256 commitId) {
        if (unreservedSupply < count) revert SoldOut(); // reverts the whole tx, fee included
        unreservedSupply -= count;
        commitId = commits.length;
        commits.push(Commit({buyer: buyer, count: count, revealed: false}));
        emit Committed(commitId, buyer, count);
    }

    function setPrices(uint256 _packPrice, uint256 _dailyPrice) external onlyOwner {
        // The owner's price starts the next window of the keeper's daily band (decisions.md #118).
        if (_packPrice != packPrice) _resetRepegDay("packPrice");
        if (_dailyPrice != dailyPrice) _resetRepegDay("dailyPrice");
        packPrice = _packPrice;
        dailyPrice = _dailyPrice;
        emit PricesSet(_packPrice, _dailyPrice);
    }

    function setSigner(address _signer) external onlyOwner {
        if (_signer == address(0)) revert ZeroAddress();
        signer = _signer;
        emit SignerSet(_signer);
    }

    /// @notice Open or close the one-time free-pack campaign (the claim-on-first-open airdrop).
    function setFreePackOpen(bool open) external onlyOwner {
        freePackOpen = open;
        emit FreePackOpenSet(open);
    }

    function setSwapRouter(ISwapRouter _swapRouter) external onlyOwner {
        swapRouter = _swapRouter;
        emit SwapRouterSet(address(_swapRouter));
    }

    /**
     * @notice Add or remove a contract allowed to call `upgrade`. Adding works only until
     *         `lockUpgraders`, and only for a deployed contract that isn't the owner; removing always works.
     * @dev    The owner, 2026-12-01 (decisions.md #95): "we should make it so the owner key can't set
     *         itself as those things", chosen as "contracts only, set once". `upgrade` burns a holder's
     *         lowercase letter without the holder signing, so an upgrader the owner could add at will was a
     *         way for one key to change any player's letters. The deploy adds Rolls and Words, then locks.
     */
    function setUpgrader(address upgrader, bool allowed) external onlyOwner {
        if (upgrader == address(0)) revert ZeroAddress();
        if (allowed) {
            if (upgradersLocked) revert RoleLocked();
            _checkRoleContract(upgrader);
        }
        isUpgrader[upgrader] = allowed;
        emit UpgraderSet(upgrader, allowed);
    }

    /// @notice Close the list of upgraders for good. The deploy calls it once Rolls and Words are on it.
    function lockUpgraders() external onlyOwner {
        upgradersLocked = true;
        emit UpgradersLocked();
    }

    /**
     * @notice Name the post-launch Forge contract (once, ever), or set address(0) to switch forging off.
     * @dev    `forge` burns five of a holder's lowercase letters without the holder signing, so, as with
     *         `setUpgrader` (decisions.md #95): the Forge must be a deployed contract that isn't the owner,
     *         and after the first one is named it can be switched off but never replaced or switched back on.
     */
    function setForger(address _forger) external onlyOwner {
        if (_forger != address(0)) {
            if (forgerNamed) revert RoleLocked();
            _checkRoleContract(_forger);
            forgerNamed = true;
        }
        forger = _forger;
        emit ForgerSet(_forger);
    }

    /// @dev A role that acts on players' letters is a deployed contract and never the owner key itself.
    function _checkRoleContract(address role) internal view {
        if (role == owner() || role.code.length == 0) revert RoleNotAContract();
    }

    /// @notice Set the letters' metadata URI (one template for every id; a client puts the id, as
    ///         64 lowercase hex digits, where it says `{id}`). ERC-1155: "Changes to the URI MUST
    ///         emit the URI event", so this emits it for each of the 52 ids, which also tells a
    ///         marketplace to read each letter again.
    function setURI(string calldata newuri) external onlyOwner {
        _setURI(newuri);
        for (uint256 id = 0; id < LETTER_IDS; id++) {
            emit URI(newuri, id);
        }
    }

    /// @notice Tell marketplaces and indexers to read these letters again (ERC-1155's `URI` event,
    ///         which is how they refresh an ERC-1155), for a change behind the same URI: a new
    ///         picture, a new trait (decisions.md #73; the owner, 2026-11-28: "Yes, add it").
    /// @dev    Emits and nothing else, as `Words.refreshMetadata` does: no storage is written, and
    ///         an id outside 0..51 is harmless to name. Owner-only so the signal stays worth acting
    ///         on. It is here before it is needed because Letters can't change after deploy.
    function refreshMetadata(uint256[] calldata ids) external onlyOwner {
        string memory current = uri(0);
        for (uint256 i = 0; i < ids.length; i++) {
            emit URI(current, ids[i]);
        }
    }

    /// @notice ERC-7572: where the collection's own metadata is (its name, description, picture,
    ///         and banner). Empty until the owner sets it.
    function contractURI() external view returns (string memory) {
        return contractMetadataURI;
    }

    /// @notice Point `contractURI()` somewhere new (owner only), and tell indexers to read it again.
    function setContractURI(string calldata newuri) external onlyOwner {
        contractMetadataURI = newuri;
        emit ContractURIUpdated();
    }

    /// @notice EIP-2981 royalty — a SIGNAL only (decisions.md "Royalty & marketplace architecture"):
    ///         open composability, no on-chain enforcement; honoring marketplaces pay the treasury.
    function setDefaultRoyalty(address receiver, uint96 bps) external onlyOwner {
        _setDefaultRoyalty(receiver, bps);
        emit RoyaltySet(receiver, bps);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC1155, ERC2981, IERC165)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }

    // --- repeg (price keeper) ---------------------------------------------------------------------

    /// @notice Keeper-driven clamped repeg of pack + daily prices. A leg equal to its current price is
    ///         skipped, so the FREE daily (dailyPrice == 0) stays at zero while the keeper passes 0. A
    ///         leg that moves a zero price, moves a price to zero, or passes its band reverts the WHOLE
    ///         call, the other leg too, so the keeper passes the current price for a leg it does not
    ///         move (the fourteenth audit pass).
    function repegPrices(uint256 packPrice_, uint256 dailyPrice_) external onlyPriceKeeper repegRateLimited {
        uint256 oldPack = packPrice;
        if (_clampRepeg("packPrice", oldPack, packPrice_)) {
            packPrice = packPrice_;
            emit Repegged("packPrice", oldPack, packPrice_);
        }
        uint256 oldDaily = dailyPrice;
        if (_clampRepeg("dailyPrice", oldDaily, dailyPrice_)) {
            dailyPrice = dailyPrice_;
            emit Repegged("dailyPrice", oldDaily, dailyPrice_);
        }
        emit PricesSet(packPrice, dailyPrice);
    }

    function setPriceKeeper(address keeper) external onlyOwner {
        _setPriceKeeper(keeper);
    }

    function setMaxMoveBps(uint16 bps) external onlyOwner {
        _setMaxMoveBps(bps);
    }
}
