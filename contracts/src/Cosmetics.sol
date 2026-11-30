// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {ERC1155Supply} from "@openzeppelin/contracts/token/ERC1155/extensions/ERC1155Supply.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ICosmetics} from "./interfaces/ICosmetics.sol";

/**
 * @title Cosmetics
 * @notice Ownable ERC-1155 NFTs for Lexigotchi Shop items and gifted card faces.
 *
 *         Each Shop `itemId` (1, 2, 3, ...) maps 1:1 to a token id here:
 *         - Card faces: holding balance >= 1 in any wallet linked to a profile unlocks that face
 *           for all words in the player's bag (equipping stays offchain and gas-free).
 *         - Plastic cases: holding one lets the player put any of their words in a case, each
 *           word for a one-time $WORD fee paid through ItemFees (decisions.md #90); the game reads
 *           both. Equipping stays offchain.
 *         - Gift-only faces (e.g. Holidays 2026): minted directly by the owner via `mintGift` on
 *           an id never listed in the Shop.
 *
 *         Kept separate from Shop.sol so upgrading the Shop (new payment rails, bundles, etc.)
 *         never changes or fractures the player-owned cosmetic collection address. Only `minter`
 *         (the active Shop) may call `mint`; the owner can rotate `minter` via `setMinter`.
 */
contract Cosmetics is ICosmetics, ERC1155, ERC1155Supply, ERC2981, Ownable2Step {
    /// @notice The collection's name and symbol, as explorers and wallets show them (ERC-1155 has
    ///         no name of its own, matching Letters.sol).
    string public constant name = "Lexigotchi Cosmetics";
    string public constant symbol = "LEXICOSMETIC";

    /// @notice Safety ceiling on EIP-2981 secondary royalties (10%).
    uint96 public constant MAX_ROYALTY_BPS = 1_000;

    /// @notice Authorized minter (the active Shop contract).
    address public minter;
    /// @notice One-time bootstrap hook so a deploy script with `owner != msg.sender` can wire the
    ///         first `minter` atomically; permanently inert once `minter` is non-zero.
    address private immutable _initializer;
    /// @notice ERC-7572 collection metadata URI (`contractURI()`).
    string internal contractMetadataURI;

    event MinterSet(address indexed minter);
    event RoyaltySet(address receiver, uint96 bps);
    /// @notice ERC-7572's update signal: read `contractURI()` again.
    event ContractURIUpdated();

    error NotMinter();
    error ZeroAddress();
    error ZeroAmount();
    error RoyaltyTooHigh();

    constructor(
        string memory _uri,
        string memory _contractUri,
        address royaltyReceiver,
        uint96 royaltyBps,
        address initialOwner
    ) ERC1155(_uri) Ownable(initialOwner) {
        if (royaltyBps > MAX_ROYALTY_BPS) revert RoyaltyTooHigh();
        if (royaltyBps > 0) {
            if (royaltyReceiver == address(0)) revert ZeroAddress();
            _setDefaultRoyalty(royaltyReceiver, royaltyBps);
            emit RoyaltySet(royaltyReceiver, royaltyBps);
        }
        _initializer = msg.sender;
        contractMetadataURI = _contractUri;
    }

    // --- minting ----------------------------------------------------------------------------------

    /// @notice Mint `amount` of cosmetic `id` to `to`. Callable only by the authorized Shop.
    function mint(address to, uint256 id, uint256 amount) external {
        if (msg.sender != minter) revert NotMinter();
        if (to == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        _mint(to, id, amount, "");
    }

    /// @notice Airdrop one copy of cosmetic `id` to each recipient (for gift-only drops such as
    ///         Holidays 2026 on a token id never listed in the Shop). Owner-only.
    function mintGift(address[] calldata recipients, uint256 id) external onlyOwner {
        for (uint256 i = 0; i < recipients.length; i++) {
            address to = recipients[i];
            if (to == address(0)) revert ZeroAddress();
            _mint(to, id, 1, "");
        }
    }

    // --- owner: minter, metadata, royalties -------------------------------------------------------

    /// @notice Set the authorized Shop minter. Callable by `owner()`, or once at deploy by the
    ///         contract deployer while `minter` is still unset (`address(0)`).
    function setMinter(address next) external {
        if (msg.sender != owner() && !(msg.sender == _initializer && minter == address(0))) {
            revert OwnableUnauthorizedAccount(msg.sender);
        }
        if (next == address(0)) revert ZeroAddress();
        minter = next;
        emit MinterSet(next);
    }

    /// @notice Update the ERC-1155 metadata URI template (`{id}` = 64 lowercase hex digits).
    ///         Call `refreshMetadata(ids)` for any live item ids so marketplaces re-read them.
    function setURI(string calldata newuri) external onlyOwner {
        _setURI(newuri);
    }

    /// @notice Emit ERC-1155 `URI` events for `ids` so marketplaces and wallets refresh metadata.
    function refreshMetadata(uint256[] calldata ids) external onlyOwner {
        string memory current = uri(0);
        for (uint256 i = 0; i < ids.length; i++) {
            emit URI(current, ids[i]);
        }
    }

    /// @notice ERC-7572: where the collection's own metadata is. Empty until set.
    function contractURI() external view returns (string memory) {
        return contractMetadataURI;
    }

    /// @notice Point `contractURI()` somewhere new (owner only), and tell indexers to read it again.
    function setContractURI(string calldata newuri) external onlyOwner {
        contractMetadataURI = newuri;
        emit ContractURIUpdated();
    }

    /// @notice EIP-2981 secondary royalty signal (unenforced, matching Letters and Words).
    ///         Pass `bps == 0` to clear the default royalty.
    function setDefaultRoyalty(address receiver, uint96 bps) external onlyOwner {
        if (bps > MAX_ROYALTY_BPS) revert RoyaltyTooHigh();
        if (bps == 0) {
            _deleteDefaultRoyalty();
            emit RoyaltySet(address(0), 0);
            return;
        }
        if (receiver == address(0)) revert ZeroAddress();
        _setDefaultRoyalty(receiver, bps);
        emit RoyaltySet(receiver, bps);
    }

    // --- overrides --------------------------------------------------------------------------------

    function _update(address from, address to, uint256[] memory ids, uint256[] memory values)
        internal
        override(ERC1155, ERC1155Supply)
    {
        super._update(from, to, ids, values);
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC1155, ERC2981) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
