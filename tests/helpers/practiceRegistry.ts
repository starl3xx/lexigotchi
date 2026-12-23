/**
 * The mainnet registry as it is with no contracts deployed, for a test of practice mode. Tests run on
 * the default network (Base mainnet), and until the mainnet deploy its registry had no addresses, so
 * those tests got practice mode for free. A test that needs it now says so:
 *
 *   vi.mock("../config/deployments.json", async (orig) => (await import("./helpers/practiceRegistry")).practiceRegistry(orig));
 */
const FLAGS = ["wordsGate", "claimTiers", "rollRounds", "wordRollRounds", "feeCaps", "repegDayCaps"];

export async function practiceRegistry(original: () => Promise<unknown>): Promise<{ default: unknown }> {
  const file = (await original()) as { default?: Record<string, unknown> } & Record<string, unknown>;
  const r = structuredClone(file.default ?? file) as Record<string, unknown> & { shop?: Record<string, unknown> };
  const none = (o: unknown) => Object.fromEntries(Object.keys((o ?? {}) as object).map((k) => [k, null]));
  Object.assign(r, { deployedAt: null, deployBlock: null, roles: none(r.roles), contracts: none(r.contracts) });
  for (const f of FLAGS) r[f] = false;
  if (r.shop) Object.assign(r.shop, { shop: null, cosmetics: null, itemFees: null, adapter: null, deployBlock: null });
  delete r.letterpress;
  return { default: r };
}
