"use client";
/**
 * Launch — the contract deployment console. Deployment is a single `forge script Deploy` run (it
 * deploys + wires the 11 contracts of the suite and seeds the fee splits), driven by env vars. This tab
 * collects every var the script reads, picks the signing mode, generates the exact command + export
 * block, and captures the printed addresses back into the deployment registry. Executes nothing
 * here — you run forge with your deployer key.
 *
 * Prices are emitted explicitly rather than left to `Deploy.s.sol`'s built-in defaults: those are a
 * frozen peg snapshot, and $WORD moves. The fields fill from the LIVE peg (params.ts) when the tab
 * opens, or once when the live price first arrives for every price nobody typed; whole $WORD in, wei out.
 * The roles, the token, and the URIs fill from the committed registry and the production routes.
 */
import { useEffect, useState } from "react";
import { CONTRACTS } from "@/lib/admin/contracts";

/** The suite's contracts with an owner (all but SaleFees). */
const OWNED_SUITE_COUNT = CONTRACTS.filter((c) => SUITE_KEYS.includes(c.key) && c.fns.some((f) => f.fn === "transferOwnership")).length;
import {
  BASE_DEPLOYMENTS,
  loadDeployments,
  saveDeployments,
  fullyDeployed,
  SUITE_KEYS,
  type ContractKey,
} from "@/lib/admin/deployments";
import { DEFAULT_PARAMS, liveWordPrice } from "@/lib/params";
import { NETWORK } from "@/lib/onchain/network";
import { CURRENT_ANSWER_POOL } from "@/lib/answerPoolVersion";
import { frozenTierTableFor } from "@/lib/tierTables";
import { rpcFlag } from "@/lib/admin/castSigner";
import {
  fmtUsd,
  fmtWordCompact,
  isAddress,
  isBytes32,
  shortAddr,
  usdToWord,
  wholeWordToWei,
} from "@/lib/admin/format";
import economy from "../../../../contracts/config/economy.json";
import { AdminCard, Banner, CopyButton, Field, SectionLabel, Select, TextField } from "../ui";
import { Check, Database, Info, ListChecks, RocketLaunch, Warning } from "../icons";

/** `word` = entered in whole $WORD, exported as 18-decimal wei. */
type FieldType = "address" | "bytes32" | "text" | "uint" | "word";

interface EnvField {
  key: string;
  label: string;
  group: string;
  required?: boolean;
  type?: FieldType;
  default?: string;
  /** A price's dollar target: filled in whole $WORD at the peg as it is when the form fills. */
  usd?: number;
  help?: string;
}

const P = DEFAULT_PARAMS.prices;
/** Whole-$WORD price at the live peg (the field unit), read when called, never at load. */
const peg = (usd: number) => String(Math.round(usdToWord(usd)));
const pegHint = (usd: number) => `${fmtUsd(usd)} · ${fmtWordCompact(usdToWord(usd))} $WORD`;
const envDefault = (f: EnvField) => (f.usd !== undefined ? peg(f.usd) : (f.default ?? ""));
const R = BASE_DEPLOYMENTS.roles;
const SITE = "https://lexigotchi.fun";

const G = {
  keys: "Network & signing",
  roles: "Roles & wiring",
  dictionary: "Dictionary (Words can't change after the deploy)",
  prices: "Prices — emitted at today's peg",
  care: "Care & prestige",
  repeg: "Repeg keeper",
  meta: "Metadata & economics",
} as const;

const ENV: EnvField[] = [
  // --- network -----------------------------------------------------------------------------------
  { key: "BASE_RPC", label: "Base RPC URL", group: G.keys, required: true, type: "text", help: "dedicated endpoint — not a public round-robin (nonce races)" },
  { key: "ETHERSCAN_API_KEY", label: "Basescan API key", group: G.keys, type: "text", help: "required by --verify" },

  // --- roles -------------------------------------------------------------------------------------
  { key: "TREASURY", label: "Treasury", group: G.roles, required: true, type: "address", default: R.treasury ?? undefined, help: "receives treasury splits + royalty signal (the owner's hardware wallet)" },
  { key: "SIGNER", label: "Signer", group: G.roles, required: true, type: "address", default: R.signer ?? undefined, help: "backend key: draws, rolls, ascension, and Words' first-day vouchers" },
  { key: "KEEPER", label: "Keeper", group: G.roles, required: true, type: "address", default: R.keeper ?? undefined, help: "operator key (resolve / epochs)" },
  { key: "ANSWERCHAIN_HEAD", label: "AnswerChain head", group: G.roles, required: true, type: "bytes32", help: `from npm run answerchain:generate -- --new-seed (answer pool ${CURRENT_ANSWER_POOL})` },
  // The registry's token for THIS network: mainnet's $WORD, or the test $WORD on Sepolia. The
  // script's own fallback is mainnet's, which would point a Sepolia suite at the wrong token for good.
  { key: "WORD_TOKEN", label: "$WORD token", group: G.roles, required: true, type: "address", default: BASE_DEPLOYMENTS.wordToken },
  { key: "SWAP_ROUTER", label: "Swap router", group: G.roles, type: "address", help: "ETH→$WORD adapter; blank = disabled" },

  // --- prices (whole $WORD in, wei out) ------------------------------------------------------------
  { key: "PACK_PRICE", label: "Pack price", group: G.prices, required: true, type: "word", usd: P.pack },
  { key: "DAILY_PRICE", label: "Daily single", group: G.prices, required: true, type: "word", default: "0", help: "free, and gated on a Farcaster id, an X account, or a Coinbase-verified wallet: keep 0" },
  { key: "ROLL_PRICE", label: "Roll price", group: G.prices, required: true, type: "word", usd: P.roll },
  // The BASE claim fee, a Common word's: rarer words pay a multiple, read from economy.json (decisions.md #60).
  { key: "CLAIM_PRICE", label: "Base claim price (Common)", group: G.prices, required: true, type: "word", usd: P.claim, help: "rarer tiers pay a multiple (economy.json claimTierMultiplierBps)" },
  { key: "SNACK_PRICE", label: "Snack price", group: G.prices, required: true, type: "word", usd: P.snack },
  { key: "PRESTIGE_FEE", label: "Prestige base fee (Gilded 1)", group: G.prices, required: true, type: "word", usd: DEFAULT_PARAMS.prestige.commitFeeUsd },

  // --- dictionary --------------------------------------------------------------------------------
  // Required by Deploy.s.sol since the salted leaves (decisions.md #108): economy.json's root is
  // unsalted and would refuse every claim.
  { key: "DICTIONARY_ROOT", label: "Dictionary root (the reserve root)", group: G.dictionary, required: true, type: "bytes32", help: "the Sets tab's Build the reserve root (or npm run sets -- reserve) against this network's database: salted, held words left out; never economy.json's" },

  // --- care --------------------------------------------------------------------------------------
  { key: "PECKISH_AFTER", label: "Peckish after", group: G.care, type: "uint", default: "86400", help: "seconds unfed → ½ yield" },
  { key: "HUNGRY_AFTER", label: "Hungry after", group: G.care, type: "uint", default: "259200", help: "seconds → 0 yield, no jackpot" },
  // 5 = the word ladder, on at launch (decisions.md #19, which reversed #11); 0 switches ascension
  // off, and the game hides it while maxLevel is 0.
  { key: "PRESTIGE_MAX_LEVEL", label: "Prestige max level", group: G.care, type: "uint", default: String(DEFAULT_PARAMS.prestige.levels), help: "5 = the word ladder, Gilded 1–4 + Holographic (on at launch, decisions.md #19); 0 = ascension off" },

  // --- repeg -------------------------------------------------------------------------------------
  { key: "PRICE_KEEPER", label: "Price keeper", group: G.repeg, type: "address", default: R.priceKeeper ?? undefined, help: "the five-minute repeg key (decisions.md #78); blank = repeg off" },
  { key: "MAX_MOVE_BPS", label: "Repeg band (bps)", group: G.repeg, type: "uint", default: "2000", help: "±20% per repeg call" },

  // --- metadata ----------------------------------------------------------------------------------
  { key: "WORDS_URI", label: "Words base URI", group: G.meta, type: "text", default: `${SITE}/api/word/`, help: "tokenURI = this + the token id" },
  { key: "LETTERS_URI", label: "Letters metadata URI", group: G.meta, type: "text", default: `${SITE}/api/letter/{id}`, help: "ERC-1155 URI template" },
  { key: "WORDS_CONTRACT_URI", label: "Words collection URI", group: G.meta, type: "text", default: `${SITE}/api/collection/words`, help: "ERC-7572 contractURI" },
  { key: "LETTERS_CONTRACT_URI", label: "Letters collection URI", group: G.meta, type: "text", default: `${SITE}/api/collection/letters`, help: "ERC-7572 contractURI" },
  { key: "ROYALTY_BPS", label: "Royalty signal (bps)", group: G.meta, type: "uint", default: "250", help: "EIP-2981 signal; 0 = skip" },
  // ON at launch (decisions.md #11, amended 2026-11-23): params' carveFraction, in bps.
  { key: "BOUNTY_CARVE_BPS", label: "Bounty carve (bps)", group: G.meta, type: "uint", default: String(Math.round(DEFAULT_PARAMS.bounty.carveFraction * 10_000)), help: "share of the pool's cut that funds the weekly bounty; 0 = off" },
];

const GROUP_ORDER = [G.keys, G.roles, G.dictionary, G.prices, G.care, G.repeg, G.meta];

type SignMode = "ledger" | "account" | "key";

const SIGN_MODES: { value: SignMode; label: string }[] = [
  { value: "ledger", label: "Ledger (hardware)" },
  { value: "account", label: "Keystore account (cast wallet)" },
  { value: "key", label: "Raw private key (env)" },
];

/** Single-quote a shell literal (with the '\'' escape) so a quote, $, backtick, or space in a value
 *  can't split the string when the block is pasted. */
function shQuote(s: string): string {
  return `'${s.replace(/'/g, "'\\''")}'`;
}

const NAME_TO_KEY = new Map(CONTRACTS.map((c) => [c.name.toLowerCase(), c.key]));

/** Pull `Name  0x…` pairs out of a pasted `forge script` log (order-independent, name-matched). */
function parseAddresses(log: string): Partial<Record<ContractKey, string>> {
  const out: Partial<Record<ContractKey, string>> = {};
  for (const line of log.split("\n")) {
    const m = line.match(/\b([A-Za-z]+)\b\s*[:=]?\s+(0x[a-fA-F0-9]{40})\b/);
    if (!m) continue;
    const key = NAME_TO_KEY.get(m[1].toLowerCase());
    if (key) out[key] = m[2];
  }
  return out;
}

export function LaunchTab() {
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(ENV.map((f) => [f.key, envDefault(f)])),
  );
  const [typed, setTyped] = useState<ReadonlySet<string>>(() => new Set());
  // The live price lands after the tab can open: fill every price nobody typed at it ONCE, when it
  // first arrives, so the export never carries the fixed fallback price (and never moves later).
  const hasLive = liveWordPrice() !== null;
  useEffect(() => {
    if (!hasLive) return;
    setVals((p) => ({ ...p, ...Object.fromEntries(ENV.filter((f) => f.usd !== undefined && !typed.has(f.key)).map((f) => [f.key, envDefault(f)])) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLive]);
  const [sign, setSign] = useState<{ mode: SignMode; sender: string; account: string }>({
    mode: "ledger",
    sender: "",
    account: "lexi-deployer",
  });
  const [log, setLog] = useState("");
  const [imported, setImported] = useState(0);

  const deployedHere = fullyDeployed(BASE_DEPLOYMENTS);
  const set = (k: string, v: string) => {
    setVals((p) => ({ ...p, [k]: v }));
    setTyped((t) => (t.has(k) ? t : new Set(t).add(k)));
  };
  const val = (k: string) => (vals[k] ?? "").trim();

  const invalid = (f: EnvField) => {
    const v = val(f.key);
    if (v === "") return false;
    if (f.type === "address") return !isAddress(v);
    if (f.type === "bytes32") return !isBytes32(v);
    if (f.type === "uint" || f.type === "word") return !/^\d+$/.test(v);
    return false;
  };

  const needsSender = sign.mode !== "key";
  const missing = [
    ...ENV.filter((f) => f.required && !val(f.key)).map((f) => f.label),
    ...(needsSender && !isAddress(sign.sender) ? ["Deployer address"] : []),
    ...(sign.mode === "account" && !sign.account.trim() ? ["Keystore account"] : []),
  ];
  const badFields = ENV.filter(invalid).map((f) => f.label);
  // One rule: the command renders only when the config is complete AND well-formed. Every partial
  // state here fails silently rather than loudly — a malformed price coerces to 0 wei (free packs),
  // a cleared price drops its export line and Deploy.s.sol falls back to its frozen peg snapshot,
  // and a bad --sender rides along in a command that looks ready. So none of them produce one.
  const blocked = badFields.length > 0 || missing.length > 0;
  // A literal 0 is valid input but means free. Only the daily single is meant to be.
  const zeroPrices = ENV.filter(
    (f) => f.type === "word" && f.key !== "DAILY_PRICE" && /^0+$/.test(val(f.key)),
  ).map((f) => f.label);

  const exportBlock = ENV.filter((f) => val(f.key) !== "")
    .map((f) => {
      const raw = f.type === "word" ? wholeWordToWei(val(f.key)) : val(f.key);
      const note = f.type === "word" ? `   # ${val(f.key)} $WORD` : "";
      return `export ${f.key}=${shQuote(raw)}${note}`;
    })
    .join("\n");

  // Trim before emitting: isAddress() validates the trimmed string, so a pasted address with stray
  // whitespace passes the required check and would otherwise land verbatim in --sender.
  // `0xYOUR_DEPLOYER` is a *loud* placeholder — forge rejects it and nobody mistakes it for an
  // address. A keystore name has no such tell, so an empty one blocks (above) instead of defaulting.
  const sender = sign.sender.trim() || "0xYOUR_DEPLOYER";
  const account = sign.account.trim();
  const signFlags =
    sign.mode === "ledger"
      ? `--ledger --sender ${sender}`
      : sign.mode === "account"
        ? `--account ${shQuote(account)} --sender ${sender}`
        : '--private-key "$DEPLOYER_PK"';

  const command = [
    "# 0 · pre-flight (repo root), in this order (docs/web3-runtime-plan.md, \"Mainnet must include\")",
    `npm run answerchain:generate -- --new-seed   # ONE TIME, answer pool ${CURRENT_ANSWER_POOL}: secret + irreplaceable, back it up offline`,
    // The freeze runs once per network and refuses to overwrite a table: once it is committed, the
    // line goes (derive:contracts below reads the frozen tiers).
    ...(NETWORK.isTestnet || frozenTierTableFor(String(NETWORK.id)) ? [] : ["npm run tiers:freeze -- --network base       # freeze the tiers (decisions.md #106), then derive"]),
    "npm run derive:contracts                     # caps, Letterpress caps, tier multipliers → config/economy.json",
    "npm run sets -- reserve                      # the salted reserve root → DICTIONARY_ROOT (needs DICTIONARY_SALT_SECRET,",
    "                                             #   and \"claimTiers\": true in the registry first)",
    "npm run contracts:setup                      # one-time: vendor forge-std + OpenZeppelin",
    "npm run contracts:test                       # every forge test must be green",
    "",
    "# 1 · env",
    exportBlock || "# (fill the required fields above)",
    "",
    "# 2 · deploy + wire the 11 contracts of the suite, seed the splits (forge runs from contracts/)",
    "#     --slow is NOT optional. It sends one tx at a time and waits for each receipt. Without it,",
    "#     forge continues past a REJECTED tx: on the Sepolia rehearsal a 'nonce too low' on the",
    "#     FeeRouter create still deployed the other 9 against an address that never existed, and",
    "#     FeeCollector.feeRouter is immutable — every fee silently misrouted, unfixable, redeploy only.",
    "cd contracts && forge script script/Deploy.s.sol:Deploy \\",
    `  ${rpcFlag()} \\`,
    "  --broadcast --verify --slow \\",
    `  ${signFlags}`,
  ].join("\n");

  // --- post-deploy address capture ---------------------------------------------------------------
  const parsed = parseAddresses(log);
  const parsedCount = SUITE_KEYS.filter((k) => parsed[k]).length;

  const saveToRegistry = () => {
    const cur = loadDeployments();
    const roles = { ...cur.roles };
    if (isAddress(val("TREASURY"))) roles.treasury = val("TREASURY");
    if (isAddress(val("SIGNER"))) roles.signer = val("SIGNER");
    if (isAddress(val("KEEPER"))) roles.keeper = val("KEEPER");
    if (isAddress(val("PRICE_KEEPER"))) roles.priceKeeper = val("PRICE_KEEPER");
    const next = {
      ...cur,
      wordToken: isAddress(val("WORD_TOKEN")) ? val("WORD_TOKEN") : cur.wordToken,
      roles,
      contracts: { ...cur.contracts, ...parsed },
    };
    // A partial paste is a work-in-progress capture, not a launch: only stamp the deploy date once
    // the whole suite is present, or the exported JSON claims a mainnet date over empty slots.
    saveDeployments({
      ...next,
      deployedAt: fullyDeployed(next) ? new Date().toISOString().slice(0, 10) : cur.deployedAt,
    });
    window.dispatchEvent(new Event("lexi:deployments"));
    setImported(parsedCount);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <RocketLaunch weight="bold" size={18} />
        <h2 className="font-display text-lg font-extrabold">Launch</h2>
      </div>

      <Banner tone={deployedHere ? "ok" : "warning"} icon={<Info weight="bold" size={14} />}>
        {deployedHere ? (
          <>
            The suite is <strong>deployed on {NETWORK.name}</strong>
            {BASE_DEPLOYMENTS.deployedAt ? ` (${BASE_DEPLOYMENTS.deployedAt})` : ""}: this tab is the record of how,
            and the form for the next deploy.{" "}
          </>
        ) : (
          <>
            The suite is <strong>not deployed on {NETWORK.name}</strong> (internally audited; the external audit is{" "}
            <code>contracts/AUDIT.md</code>).{" "}
          </>
        )}
        Deployment is one <code>forge script</code> run from your deployer key; this console assembles its inputs and
        walks the steps. The Shop, Cosmetics, and ItemFees deploy after it with their own scripts.
      </Banner>

      <AdminCard title="Deploy configuration">
        {GROUP_ORDER.map((g) => (
          <div key={g} className="mb-4 last:mb-0">
            <SectionLabel>{g}</SectionLabel>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {ENV.filter((f) => f.group === g).map((f) => (
                <Field
                  key={f.key}
                  label={
                    <>
                      {f.label}
                      {f.required && <span className="text-candy"> *</span>}
                    </>
                  }
                  hint={f.help}
                >
                  <TextField
                    value={vals[f.key] ?? ""}
                    onChange={(e) => set(f.key, e.target.value)}
                    placeholder={f.type === "word" ? "whole $WORD" : (f.type ?? "value")}
                    invalid={invalid(f)}
                  />
                </Field>
              ))}
            </div>
          </div>
        ))}
        <p className="mt-2 text-[11px] text-ink/45">
          Price fields are entered in <strong>whole $WORD</strong> and exported as wei, filled from the{" "}
          {liveWordPrice() ? "live" : <strong>FIXED FALLBACK (the live price hasn&apos;t loaded)</strong>} peg (
          {fmtWordCompact(usdToWord(1))} $WORD to the dollar). Emit them explicitly: the script&apos;s built-in
          defaults are a frozen snapshot. Per-letter caps ({economy.caps.length} ids,{" "}
          {economy.totalSupplyCap.toLocaleString("en-US")} total) and the claim tier multipliers are read from{" "}
          <code>config/economy.json</code> by the script, not env. The dictionary root is NOT: it is{" "}
          <code>DICTIONARY_ROOT</code> above, the salted reserve root. Before a network&apos;s first deploy, the Sets tab&apos;s{" "}
          <strong>Build the reserve root</strong> shows it with nothing to send (it needs <code>&quot;claimTiers&quot;: true</code> in this
          network&apos;s registry and <code>DICTIONARY_SALT_SECRET</code> on the server).
        </p>
      </AdminCard>

      <AdminCard title="Deployer key">
        <SectionLabel>how forge signs the deploy — the suite&apos;s first owner</SectionLabel>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <Field label="Signing mode" hint="hardware is the launch posture">
            <Select
              value={sign.mode}
              onChange={(v) => setSign((p) => ({ ...p, mode: v as SignMode }))}
              options={SIGN_MODES}
            />
          </Field>
          {sign.mode === "account" && (
            <Field label="Keystore account" hint="cast wallet import <name>">
              <TextField value={sign.account} onChange={(e) => setSign((p) => ({ ...p, account: e.target.value }))} />
            </Field>
          )}
          {needsSender ? (
            <Field label={<>Deployer address<span className="text-candy"> *</span></>} hint="must match the signing device">
              <TextField
                value={sign.sender}
                onChange={(e) => setSign((p) => ({ ...p, sender: e.target.value }))}
                placeholder="0x…"
                invalid={!!sign.sender.trim() && !isAddress(sign.sender)}
              />
            </Field>
          ) : (
            <div className="self-end text-[11px] text-ink/55">
              Export <code>DEPLOYER_PK</code> in your shell — never paste a private key into this console.
            </div>
          )}
        </div>
        <p className="mt-2 text-[11px] text-ink/45">
          The deployer owns all {OWNED_SUITE_COUNT} owned contracts of the suite at first. Hand them to the owner hardware wallet immediately after
          (Ownable2Step: transfer → accept, in Access &amp; Safety).
        </p>
      </AdminCard>

      <AdminCard
        title="Deploy command"
        action={blocked ? undefined : <CopyButton text={command} label="Copy" />}
      >
        {badFields.length > 0 && (
          <Banner tone="error" icon={<Warning weight="bold" size={14} />}>
            Malformed: {badFields.join(", ")}
          </Banner>
        )}
        {missing.length > 0 && (
          <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
            Missing: {missing.join(", ")}
          </Banner>
        )}
        {!blocked && zeroPrices.length > 0 && (
          <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
            Zero price on {zeroPrices.join(", ")} — that ships free forever. Only the daily single is
            meant to be 0.
          </Banner>
        )}
        {blocked ? (
          <div className="mt-2 rounded-xl border-2 border-dashed border-candy/50 bg-candy/[0.06] p-4 text-center text-xs font-bold text-ink/50">
            Command withheld until every field above is filled and well-formed — an incomplete deploy
            config fails silently, not loudly.
          </div>
        ) : (
          <pre className="mt-2 overflow-x-auto rounded-xl border-2 border-ink bg-ink/[0.04] p-3 font-mono text-[11px] leading-relaxed text-ink/85">
            {command}
          </pre>
        )}
      </AdminCard>

      <AdminCard title="Deploy order">
        <SectionLabel>
          the suite&apos;s {SUITE_KEYS.length} contracts (Deploy.s.sol), then the Shop and Cosmetics (DeployShop.s.sol) and
          ItemFees (DeployItemFees.s.sol): constructor inputs
        </SectionLabel>
        <ol className="space-y-2">
          {[...CONTRACTS].sort((a, b) => a.order - b.order).map((c) => (
            <li key={c.key} className="border-t-2 border-ink/10 pt-2 first:border-0 first:pt-0">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-xs text-ink/40">{c.order}</span>
                <span className="font-display text-sm font-extrabold">{c.name}</span>
              </div>
              <p className="text-xs text-ink/55">{c.purpose}</p>
              <p className="mt-0.5 font-mono text-[10px] text-ink/45">{c.ctor.map((a) => `${a.type} ${a.name}`).join(", ")}</p>
            </li>
          ))}
        </ol>
      </AdminCard>

      <AdminCard
        title="Capture the deployed addresses"
        action={
          parsedCount > 0 ? (
            <button
              onClick={saveToRegistry}
              className="inline-flex items-center gap-1.5 rounded-lg border-2 border-ink bg-teal px-3 py-1.5 text-xs font-bold text-paper active:translate-y-[1px]"
            >
              {imported > 0 ? <Check weight="bold" size={13} /> : <Database weight="bold" size={13} />}
              {imported > 0 ? `Saved ${imported}` : `Save ${parsedCount} to registry`}
            </button>
          ) : undefined
        }
      >
        <SectionLabel>paste the forge output: the {SUITE_KEYS.length} printed lines are matched by name (and Shop, Cosmetics, ItemFees from their scripts)</SectionLabel>
        <textarea
          value={log}
          onChange={(e) => {
            setLog(e.target.value);
            setImported(0);
          }}
          rows={5}
          spellCheck={false}
          placeholder={"FeeRouter         0x…\nLetters           0x…\n…"}
          className="mt-2 w-full rounded-xl border-[3px] border-ink bg-paper px-3 py-2 font-mono text-[11px] outline-none focus:bg-paper-dark/40"
        />
        <div className="mt-3 grid gap-1 sm:grid-cols-2">
          {SUITE_KEYS.map((k) => {
            const c = CONTRACTS.find((x) => x.key === k)!;
            const addr = parsed[k];
            return (
              <div key={k} className="flex items-baseline justify-between gap-2 border-t-2 border-ink/10 py-1 text-xs">
                <span className="font-bold text-ink/70">{c.name}</span>
                <span className={`font-mono text-[11px] ${addr ? "text-teal" : "text-ink/30"}`}>
                  {addr ? shortAddr(addr) : "—"}
                </span>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-ink/45">
          Saving writes the addresses (plus treasury / signer / keeper from above) into the browser registry, the same
          store the Deployments tab exports — commit that JSON to make it permanent. A partial paste saves what it
          found but leaves the deploy date alone; only the whole suite ({SUITE_KEYS.length}) stamps it.
        </p>
      </AdminCard>

      <AdminCard title="After launch">
        <ul className="space-y-1.5 text-sm text-ink/75">
          {[
            "FIRST: cast call each of Letters/Words/Rolls/Staking/Prestige feeRouter() and confirm all five equal the deployed FeeRouter. It is immutable — if any is wrong the suite misroutes every fee and must be redeployed.",
            `Capture the ${SUITE_KEYS.length} printed addresses above, then export the JSON from Deployments and commit config/deployments.json (with the flags: wordsGate, claimTiers, answerPool, rollRounds, wordRollRounds, feeCaps, repegDayCaps). Before that PR merges, run npm run registry:check -- --network base on its branch: every flag must match the deployed code.`,
            "Deploy the Shop and Cosmetics, then ItemFees, and add them to the registry's shop block.",
            "Read the wiring in Access & Safety: every check there must say ok (collectors, payers, upgraders, keys, the Shop).",
            "Confirm the Words base URI resolves (tokenURI = base + decimal tokenId) and the metadata server is live.",
            "Hand ownership of every owned contract to the owner's hardware wallet: transfer, then accept (Access & Safety).",
            "Confirm the keeper, signer, and price keeper are the production keys (System), and that the server signer is Words' claim signer.",
            "Seed the Rewards Pool if bootstrapping early yield (Treasury & Pools).",
            "Close the free-pack campaign (Letters · setFreePackOpen false) when the window ends — it ships OPEN, so there is nothing to switch on at launch.",
          ].map((s, i) => (
            <li key={i} className="flex items-start gap-2">
              <ListChecks weight="bold" size={15} className="mt-0.5 shrink-0 text-teal" /> {s}
            </li>
          ))}
        </ul>
      </AdminCard>
    </div>
  );
}
