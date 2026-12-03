/**
 * A paid call the contract refused because its price moved (decisions.md #116).
 *
 * Every paid call names the most it may charge: the price the player was shown (`PaidOpts` in
 * actions.ts). When the price keeper moves the price up between the read and the send, the
 * contract reverts `PriceAboveMax(price, maxPrice)` (FeeCollector.sol) and charges nothing. The
 * game then says so in one sentence and reads the prices again, so the next tap shows the new one.
 *
 * Wallets and nodes report a revert in different words: some decode the error's name, most pass
 * its four bytes along. Either is recognised. Pure, so it is tested without a wallet.
 */
import { toFunctionSelector } from "viem";

/** `PriceAboveMax(uint256,uint256)`'s four bytes, as revert data starts with them. */
export const PRICE_ABOVE_MAX_SELECTOR = toFunctionSelector("PriceAboveMax(uint256,uint256)");

/** What the player reads. Nothing was charged: the call reverted before it collected. */
export const PRICE_MOVED_LINE = "The cost went up since you looked, so nothing was charged. Check the new cost and try again.";

/** True when a send's error is the contract's `PriceAboveMax`, by name or by its four bytes. */
export function priceMoved(message: string): boolean {
  return /PriceAboveMax/.test(message) || message.toLowerCase().includes(PRICE_ABOVE_MAX_SELECTOR);
}
