"use client";
/**
 * React hook pairing live game state (`freeSnackUsed`, `freeSnackState`, `price("snack")`) with
 * pure `wakeCost.ts` helpers. Reads only `useGame()`, so every Wake surface stays decoupled from
 * wagmi/profile providers in practice mode and component tests.
 */
import { useGame, wordAndUsd, type OwnedWord } from "./state";
import {
  eachWakeCostLine,
  resolveWakeFreeState,
  todayBothWakeCostLine,
  wakeCostSummary,
  type WakeCostSummary,
  type WakeFreeState,
} from "./wakeCost";

export function useWakeFreeState(
  targets: readonly Pick<OwnedWord, "mine">[],
  opts?: { anyFirst?: boolean },
): WakeFreeState {
  const { state } = useGame();
  return resolveWakeFreeState({
    chainBacked: state.chainBacked,
    freeSnackUsed: state.freeSnackUsed,
    serverState: state.freeSnackState,
    targets,
    anyFirst: opts?.anyFirst,
  });
}

export function useWakeCost(
  targets: readonly Pick<OwnedWord, "mine">[],
  opts?: { anyFirst?: boolean },
): {
  freeState: WakeFreeState;
  cost: WakeCostSummary;
  bothLine: string;
  eachLine: string;
  ready: boolean;
} {
  const g = useGame();
  const { state } = g;
  const freeState = useWakeFreeState(targets, opts);
  const hasPrice = typeof g.price === "function";
  const snackPrice = hasPrice ? g.price("snack") : 0;
  const formatAmount = (w: number) => wordAndUsd(state, w);
  const cost = wakeCostSummary({ count: targets.length, snackPrice, freeState, formatAmount });
  const bothLine = todayBothWakeCostLine({ allCount: targets.length, snackPrice, freeState, formatAmount });
  const eachLine = eachWakeCostLine({ snackPrice, freeState, formatAmount });
  return { freeState, cost, bothLine, eachLine, ready: Boolean(state.pricesKnown && hasPrice) };
}
