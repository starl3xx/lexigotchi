import type { View } from "./state";
import type { ChainStatus } from "./ChainGate";

/**
 * Views that depend on the player's own wallet (their desk, letters, words, and free pack).
 * Every other view in `/play` shows shared public information and stays openly browsable without
 * a connected wallet (`PUBLIC_VIEWS` in GameApp.tsx).
 */
export const WALLET_ONLY_VIEWS: ReadonlySet<View> = new Set<View>(["home", "bag", "mint", "claim"]);

/** True when a view requires a connected wallet in the chain game. */
export function isWalletOnlyView(view: View): boolean {
  return WALLET_ONLY_VIEWS.has(view);
}

/** True when the live chain game has no wallet connected (never true in practice mode). */
export function isSignedOut(state: { chainBacked: boolean; status: ChainStatus }): boolean {
  return state.chainBacked && state.status === "no-wallet";
}

/**
 * Tailored one-line hooks shown above ConnectPanel when a signed-out visitor clicks one of the
 * wallet-only tabs (`bag`, `mint`, `claim`). `home` (Today) is the front door itself, so it shows
 * ConnectPanel directly with peek links underneath instead.
 */
export const GATED_VIEW_HOOK: Partial<Record<View, string>> = {
  bag: "Your letters, words, and card faces live in your wallet. Connect to open your collection.",
  mint: "Your first 15 letters are free (a pack of 5 plus 10 daily letters). Connect a wallet to claim them.",
  claim: "Five letters make a word nobody else can own. Connect to see which words your letters can spell.",
};

/**
 * Scrolls the onscreen ConnectPanel into view and focuses its primary connect button. Used by the
 * top-bar Connect button when the visitor is already standing on a gated screen.
 */
export function focusConnectDoor(): void {
  if (typeof document === "undefined") return;
  const door = document.getElementById("connect-wallet-door");
  door?.scrollIntoView({ behavior: "smooth", block: "center" });
  const primary = door?.querySelector<HTMLButtonElement>("[data-connect-primary='true']:not(:disabled)");
  primary?.focus();
}
