// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/**
 * @title RepegKeeper
 * @notice Shared mixin giving a contract a dedicated price-keeper hot-key role and an on-chain
 *         max-move clamp, so an automated keeper can repeg prices within a bounded band WITHOUT the
 *         owner in the loop (no multisig). Storage-only, like {FeeCollector}: the inheriting contract
 *         exposes the owner-gated config (`setPriceKeeper` / `setMaxMoveBps`) and the
 *         `onlyPriceKeeper` repeg entrypoints, which call `_clampRepeg` and write only price fields.
 *
 *         `priceKeeper` defaults to address(0) = repeg DISABLED (a safe freeze default); the owner
 *         wires the hot key post-deploy. The clamp + a per-contract REPEG_COOLDOWN bound the blast
 *         radius of a bad price feed or a leaked keeper key: at most one `maxMoveBps` move per cooldown
 *         window (so the per-call clamp cannot be looped in a single tx), can never move a price
 *         off zero, and can never zero a live price — so a price the owner has set to 0 (e.g. the FREE
 *         daily) can never start charging via the keeper, and a live price can never be zeroed by it.
 *         Going on/off zero, or moving beyond the band, stays an owner-only action via the original
 *         unclamped setters. The keeper is a distinct role from the resolution keeper (jackpot/epochs).
 *
 *         THE DAILY BAND (decisions.md #118). The cooldown alone still let the clamp compound: one
 *         20% move every five minutes is about a 9x move in an hour. So each price also keeps a
 *         24-hour window: its first keeper move opens the window at the price it moves FROM, and no
 *         keeper move in that window may take the price more than REPEG_DAY_CAP_BPS (25%) from that
 *         price. The first move after the window has run out opens the next one. The window restarts
 *         rather than rolls (a rolling window needs the price's history), so two windows back to back
 *         allow at most 1.25 x 1.25 (about +56%) or 0.75 x 0.75 (about -44%) from where the first
 *         began. But a price that sits at one edge of a window near its end (an honest move after
 *         a big swing can leave it there) can be swung across that end to about 2.08x up
 *         (1.25 x 1.25 / 0.75) or down to 0.45x (0.75 x 0.75 / 1.25), in five moves of at most 20%
 *         over 20 minutes (the fourteenth audit pass): bounded, where the cooldown alone was not.
 *         The cap is a constant, so it is no owner setting. An owner price setter clears its
 *         price's window (`_resetRepegDay`): the owner's price is the next window's start, and the
 *         owner stays the fast override.
 */
abstract contract RepegKeeper {
    uint16 internal constant REPEG_DENOM_BPS = 10_000;
    // Min seconds between repegs of THIS contract — at most one move per window, so a leaked keeper key
    // can't loop the per-call clamp in a single tx/block to compound a price arbitrarily. Hardcoded so
    // it can't be misconfigured to 0; the owner's unclamped setters remain the fast override.
    uint32 internal constant REPEG_COOLDOWN = 5 minutes;
    /// @dev How far a keeper may take a price from where its current day began, in bps (decisions.md #118).
    ///      The off-chain keeper plans inside this same window (lib/keeper/repegRun.ts `bandRefsFrom`,
    ///      where the registry says `repegDayCaps`), never from a rolling day of its own: the two
    ///      disagree after a window restarts or an owner sets a price (the fourteenth audit pass).
    uint16 internal constant REPEG_DAY_CAP_BPS = 2_500;
    uint32 internal constant REPEG_DAY = 1 days;

    /// @notice One price's daily band: the price its current window began at, and when (0: no window).
    struct RepegDay {
        uint256 ref;
        uint64 since;
    }

    address public priceKeeper;
    uint16 public maxMoveBps;
    uint64 public lastRepegAt; // block time of this contract's last repeg (the cooldown anchor)
    /// @notice Each price's daily band, by the id its `Repegged` event names ("rollPrice", ...).
    mapping(bytes32 priceId => RepegDay) public repegDay;

    event PriceKeeperSet(address priceKeeper);
    event MaxMoveBpsSet(uint16 maxMoveBps);
    event Repegged(bytes32 indexed priceId, uint256 oldPrice, uint256 newPrice);

    error NotPriceKeeper();
    error RepegTooLarge();
    error RepegTooSoon();
    error BadMaxMoveBps();
    error RepegPastDayCap();

    modifier onlyPriceKeeper() {
        if (msg.sender != priceKeeper) revert NotPriceKeeper();
        _;
    }

    /// @dev At most one repeg of this contract per REPEG_COOLDOWN window. Within one tx/block
    ///      `block.timestamp` is constant, so a second repeg always reverts — defeating the
    ///      loop-the-clamp-in-one-tx exploit while leaving the keeper's normal (hourly / on-drift)
    ///      cadence unaffected.
    modifier repegRateLimited() {
        // lastRepegAt == 0 ⇒ never repegged, so there is no prior move to space from (also keeps a
        // low genesis/test block.timestamp from blocking the first repeg).
        if (lastRepegAt != 0 && block.timestamp < uint256(lastRepegAt) + REPEG_COOLDOWN) revert RepegTooSoon();
        lastRepegAt = uint64(block.timestamp);
        _;
    }

    function _setPriceKeeper(address keeper) internal {
        priceKeeper = keeper;
        emit PriceKeeperSet(keeper);
    }

    function _setMaxMoveBps(uint16 bps) internal {
        if (bps > REPEG_DENOM_BPS) revert BadMaxMoveBps(); // a band > 100% would let one call ~halve/double a price
        maxMoveBps = bps;
        emit MaxMoveBpsSet(bps);
    }

    /// @dev Decide whether a keeper may move price `priceId` from `current` to `next`. Returns false
    ///      when the value is unchanged (the caller skips the write + event). Reverts {RepegTooLarge} if
    ///      the move exceeds `maxMoveBps`, or if it would cross zero in either direction (on/off zero is
    ///      owner-only), and {RepegPastDayCap} if it would take the price more than REPEG_DAY_CAP_BPS
    ///      from where its current window began (opening a new window first when none is running).
    ///      Compares against this contract's OWN stored price, the sole authority on it.
    function _clampRepeg(bytes32 priceId, uint256 current, uint256 next) internal returns (bool changed) {
        if (next == current) return false;
        if (current == 0 || next == 0) revert RepegTooLarge();
        uint256 delta = next > current ? next - current : current - next;
        if (delta * REPEG_DENOM_BPS > current * uint256(maxMoveBps)) revert RepegTooLarge();
        RepegDay storage day = repegDay[priceId];
        if (day.since == 0 || block.timestamp >= uint256(day.since) + REPEG_DAY) {
            day.ref = current; // a new window starts at the price this move leaves
            day.since = uint64(block.timestamp);
        }
        uint256 ref = day.ref;
        uint256 drift = next > ref ? next - ref : ref - next;
        if (drift * REPEG_DENOM_BPS > ref * uint256(REPEG_DAY_CAP_BPS)) revert RepegPastDayCap();
        return true;
    }

    /// @dev An owner price setter calls this for each price it sets: the window is cleared, so the
    ///      next keeper move starts a new one at the owner's price.
    function _resetRepegDay(bytes32 priceId) internal {
        delete repegDay[priceId];
    }
}
