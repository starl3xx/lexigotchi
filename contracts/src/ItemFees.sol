// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IFeeRouter} from "./interfaces/IFeeRouter.sol";
import {IPackPricePeg} from "./Shop.sol";

/**
 * @title ItemFees
 * @notice A one-time $WORD fee to use a Shop item on one thing: today, putting a word in its plastic
 *         case (decisions.md #90; starl3xx, 2026-11-30: a player buys the case once in the Shop,
 *         "then in order to equip it on one of their words, they pay a one-time $1 fee in $WORD").
 *         It is meant to be reused (the owner: "something we can reuse for other items ... and
 *         potentially for different $WORD amounts"): each item has its own fee, set by the owner.
 *
 *         - **A fee is set in dollars and paid in $WORD** at the price keeper's peg, the Shop's own
 *           conversion: Letters' pack price (the $WORD for one pack) per `pegPackUsdc` (the pack's
 *           dollar price, 1e6 = $1). `maxWordIn` caps what a payer pays if the peg moves between
 *           the quote and the transaction.
 *         - **It is split like the item's fee source.** The $WORD goes from the payer straight to
 *           the FeeRouter and is booked against `source` (the case: a source with the 75/10/10/5
 *           split; the owner: "the $WORD fee would be split the same way pack/roll/claim etc
 *           are"). This contract never holds $WORD.
 *         - **It is paid once, for good.** `paid[itemId][target][payer]` is set and never cleared,
 *           and a wallet can't pay the same fee twice. The router and the peg can be changed by
 *           the owner, so the record outlives a new router: a contract that fixed them at deploy
 *           would have to be replaced, and its record with it.
 *         - **Nothing here checks who holds the target or the item.** A staked word is held by the
 *           Staking contract, and a player's wallets are linked off chain. The game decides what a
 *           paid fee lets a player do (for a case: they must hold the case too). Paying for
 *           someone else's word is a gift to them.
 *
 *         Trust: the owner sets each item's price and source, the router, and the peg, and can
 *         pause. No path moves more of a payer's $WORD than `maxWordIn`, and none withdraws: there
 *         is never anything here to withdraw.
 */
contract ItemFees is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice One item's fee: its dollar price (USDC units, 1e6 = $1), the FeeRouter source whose
    ///         split it takes, and whether it can be paid now.
    struct Fee {
        uint128 priceUsdc;
        uint8 source;
        bool active;
    }

    IERC20 public immutable word;
    IFeeRouter public feeRouter;
    /// @notice The price keeper's peg: Letters' `packPrice()`, the $WORD for one pack.
    IPackPricePeg public pegSource;
    /// @notice The pack's dollar price in USDC units (1e6 = $1), which `packPrice()` is worth.
    uint256 public pegPackUsdc;

    /// @notice Each item's fee, by Shop item id.
    mapping(uint256 itemId => Fee) public fees;
    /// @notice Whether `payer` has paid `itemId`'s fee for `target` (for a case, a word's token id).
    mapping(uint256 itemId => mapping(uint256 target => mapping(address payer => bool))) public paid;

    event FeeSet(uint256 indexed itemId, uint128 priceUsdc, uint8 source, bool active);
    event FeePaid(
        address indexed payer, uint256 indexed itemId, uint256 indexed target, uint256 wordAmount, uint128 priceUsdc, uint8 source
    );
    event FeeRouterSet(address feeRouter);
    event PegSet(address pegSource, uint256 pegPackUsdc);

    error ZeroAddress();
    error ZeroPrice();
    error NoFee(uint256 itemId);
    error NoPeg();
    error AlreadyPaid(uint256 itemId, uint256 target);
    error FeeAboveMax(uint256 fee, uint256 maxWordIn);

    constructor(IERC20 _word, IFeeRouter _feeRouter, IPackPricePeg _pegSource, uint256 _pegPackUsdc, address initialOwner)
        Ownable(initialOwner)
    {
        if (address(_word) == address(0)) revert ZeroAddress();
        word = _word;
        _setFeeRouter(_feeRouter);
        _setPeg(_pegSource, _pegPackUsdc);
    }

    // --- paying -----------------------------------------------------------------------------------

    /// @notice The $WORD `itemId`'s fee costs now: its dollar price at the peg. Reverts when the
    ///         item has no active fee, or the peg reads zero or too low to price it (a fee that
    ///         rounds to no $WORD would make the item free).
    function quote(uint256 itemId) public view returns (uint256 amount) {
        Fee memory f = fees[itemId];
        if (!f.active) revert NoFee(itemId);
        amount = Math.mulDiv(f.priceUsdc, pegSource.packPrice(), pegPackUsdc);
        if (amount == 0) revert NoPeg();
    }

    /**
     * @notice Pay `itemId`'s fee for `target`, once. The payer approves this contract for the
     *         $WORD; it goes straight to the FeeRouter and is split like the item's source.
     * @param maxWordIn The most $WORD the payer will pay (their quote, with room for the peg to move).
     * @return amount The $WORD paid.
     */
    function pay(uint256 itemId, uint256 target, uint256 maxWordIn) external nonReentrant whenNotPaused returns (uint256 amount) {
        if (paid[itemId][target][msg.sender]) revert AlreadyPaid(itemId, target);
        amount = quote(itemId);
        if (amount > maxWordIn) revert FeeAboveMax(amount, maxWordIn);
        Fee memory f = fees[itemId];
        paid[itemId][target][msg.sender] = true;
        word.safeTransferFrom(msg.sender, address(feeRouter), amount);
        feeRouter.route(f.source, amount);
        emit FeePaid(msg.sender, itemId, target, amount, f.priceUsdc, f.source);
    }

    // --- owner ------------------------------------------------------------------------------------

    /// @notice Set `itemId`'s fee. `source` is a FeeRouter source; one the router doesn't know makes
    ///         `pay` revert there (the router's own check), so a new router's sources can be used.
    function setFee(uint256 itemId, uint128 priceUsdc, uint8 source, bool active) external onlyOwner {
        if (active && priceUsdc == 0) revert ZeroPrice();
        fees[itemId] = Fee({priceUsdc: priceUsdc, source: source, active: active});
        emit FeeSet(itemId, priceUsdc, source, active);
    }

    /// @notice Point at another FeeRouter (a new suite). This contract must be its collector.
    function setFeeRouter(IFeeRouter next) external onlyOwner {
        _setFeeRouter(next);
    }

    /// @notice Point at another peg: a new Letters, or a new pack price in dollars.
    function setPeg(IPackPricePeg next, uint256 packUsdc) external onlyOwner {
        _setPeg(next, packUsdc);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function _setFeeRouter(IFeeRouter next) private {
        if (address(next) == address(0)) revert ZeroAddress();
        feeRouter = next;
        emit FeeRouterSet(address(next));
    }

    function _setPeg(IPackPricePeg next, uint256 packUsdc) private {
        if (address(next) == address(0)) revert ZeroAddress();
        if (packUsdc == 0) revert NoPeg();
        pegSource = next;
        pegPackUsdc = packUsdc;
        emit PegSet(address(next), packUsdc);
    }
}
