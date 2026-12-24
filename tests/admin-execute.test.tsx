// @vitest-environment jsdom
/**
 * "Execute in wallet" in the operator console (components/admin/ExecuteButton, useAdminExecute,
 * lib/admin/execute). What is pinned:
 *   - the checks run from the CONNECTED wallet, and a wrong wallet is named before anything is sent;
 *   - a send goes through the chokepoint (wallet_sendCalls with the builder suffix), on the game's chain;
 *   - a send that may still land locks EVERY button until a reload: a seed must never go out twice;
 *   - a typed phrase stands before the wallet for the calls that ask for one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { encodeFunctionData } from "viem";
import { NETWORK } from "@/lib/onchain/network";
import { lettersAbi } from "@/lib/onchain/abis";
import { BUILDER_DATA_SUFFIX } from "@/lib/onchain/builderCode";
import { CONTRACTS, CONTRACT_BY_KEY } from "@/lib/admin/contracts";
import { ABI_BY_KEY } from "@/lib/admin/abiByKey";
import { batchKey, checkSteps, roleOf, verdictOf, type CheckReader } from "@/lib/admin/execute";
import type { TxIntent } from "@/lib/admin/tx";
import { buildIntent } from "@/lib/admin/tx";

const OWNER = "0x51e29ba3ff9ebdb5e6d32f6ab52f2fd3b21ae1e3";
const OTHER = "0x9999999999999999999999999999999999999999";
const KEEPER = "0x2222222222222222222222222222222222222222";
const LETTERS = "0x1111111111111111111111111111111111111111";
const WORDS = "0x3333333333333333333333333333333333333333";
const HASH = `0x${"ab".repeat(32)}`;

// --- the wallet and the chain, faked ------------------------------------------------------------

let account: { address?: string; isConnected: boolean } = { address: OWNER, isConnected: true };
const requests: { method: string; params?: unknown[] }[] = [];
let callsStatus: unknown = { status: 200, receipts: [{ transactionHash: HASH, status: "0x1" }] };
/** "batch": an ERC-5792 wallet. "fallback": no wallet_sendCalls, so one transaction a call. */
let walletMode: "batch" | "fallback" = "batch";
/** In the fallback, how the second eth_sendTransaction answers. */
let secondSend: "ok" | "throws" | "declined" = "ok";
const provider = {
  request: vi.fn(async ({ method, params }: { method: string; params?: unknown[] }) => {
    requests.push({ method, params });
    if (method === "eth_chainId") return NETWORK.idHex;
    if (method === "wallet_sendCalls") {
      if (walletMode === "fallback") throw Object.assign(new Error("Method not found"), { code: -32601 });
      return { id: "batch-1" };
    }
    if (method === "eth_sendTransaction") {
      const n = requests.filter((r) => r.method === "eth_sendTransaction").length;
      if (n === 2 && secondSend === "throws") throw Object.assign(new Error("relay timed out"), { code: -32603 });
      if (n === 2 && secondSend === "declined") throw Object.assign(new Error("User rejected"), { code: 4001 });
      return `0x${String(n).repeat(64)}`;
    }
    if (method === "wallet_getCallsStatus") return callsStatus;
    throw new Error(`unexpected ${method}`);
  }),
};
vi.mock("wagmi", async (orig) => ({
  ...(await orig<typeof import("wagmi")>()),
  useAccount: () => ({ ...account, connector: { getProvider: async () => provider } }),
  useConnections: () => [{ connector: "one" }, { connector: "two" }],
  useDisconnect: () => ({ disconnectAsync }),
}));
const disconnectAsync = vi.fn(async () => undefined);
const openConnectModal = vi.fn();
let modalOpen = false;
vi.mock("@rainbow-me/rainbowkit", () => ({ useConnectModal: () => ({ openConnectModal: account.isConnected ? undefined : openConnectModal, connectModalOpen: modalOpen }) }));

let roleHolder = OWNER;
let dryRunReverts = false;
let receipt: { status: "success" | "reverted" } | null = { status: "success" };
const client = {
  readContract: vi.fn(async () => roleHolder),
  call: vi.fn(async () => {
    if (dryRunReverts) throw new Error("execution reverted");
    return { data: "0x" };
  }),
  getTransactionReceipt: vi.fn(async () => {
    if (!receipt) throw Object.assign(new Error("none"), { name: "TransactionReceiptNotFoundError" });
    return receipt;
  }),
  getTransaction: vi.fn(async () => {
    throw Object.assign(new Error("none"), { name: "TransactionNotFoundError" });
  }),
  waitForTransactionReceipt: vi.fn(async () => ({ status: "success" })),
};
vi.mock("@/lib/onchain/reads", async (orig) => ({ ...(await orig<object>()), getPublicClient: () => client }));
// Two reads, no waiting: the schedule's length is not what is tested here.
vi.mock("@/lib/onchain/settle", async (orig) => ({ ...(await orig<object>()), SETTLE_OFFSETS_MS: [0, 0] }));

const { ExecuteButton } = await import("@/components/admin/ExecuteButton");
const { resetExecuteStore } = await import("@/components/admin/useAdminExecute");
const { useSwitchWallet, useWalletSwitch } = await import("@/components/admin/walletSwitch");

function keeperIntent(at: string, keeper = KEEPER): TxIntent {
  const def = CONTRACT_BY_KEY.letters;
  return buildIntent(def, def.fns.find((f) => f.fn === "setPriceKeeper")!, at, { keeper });
}

beforeEach(() => {
  account = { address: OWNER, isConnected: true };
  requests.length = 0;
  callsStatus = { status: 200, receipts: [{ transactionHash: HASH, status: "0x1" }] };
  roleHolder = OWNER;
  dryRunReverts = false;
  receipt = { status: "success" };
  walletMode = "batch";
  secondSend = "ok";
  vi.clearAllMocks();
  resetExecuteStore();
});
afterEach(cleanup);

const sends = () => requests.filter((r) => r.method === "wallet_sendCalls");
const txSends = () => requests.filter((r) => r.method === "eth_sendTransaction");
const click = async (name: RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};

// --- the rules -----------------------------------------------------------------------------------

describe("the checks before a send", () => {
  it("reads only a role view the contract really has, for every function in the console", () => {
    for (const c of CONTRACTS) {
      const views = new Set(ABI_BY_KEY[c.key].filter((x) => x.type === "function" && x.inputs.length === 0).map((x) => (x as { name: string }).name));
      for (const fn of c.fns) {
        const view = roleOf(buildIntent(c, fn, LETTERS, {}));
        if (view) expect(views.has(view), `${c.name}.${fn.fn} reads ${view}()`).toBe(true);
      }
    }
  });

  it("knows which role each call needs", () => {
    expect(roleOf(keeperIntent(LETTERS))).toBe("owner");
    const jackpot = CONTRACT_BY_KEY.jackpot;
    const keeperFn = jackpot.fns.find((f) => f.kind === "keeper")!;
    expect(roleOf(buildIntent(jackpot, keeperFn, LETTERS, {}))).toBe("keeper");
    const repeg = CONTRACT_BY_KEY.letters.fns.find((f) => f.fn === "repegPrices")!;
    expect(roleOf(buildIntent(CONTRACT_BY_KEY.letters, repeg, LETTERS, {}))).toBe("priceKeeper");
    const flush = CONTRACT_BY_KEY.saleFees.fns.find((f) => f.fn === "flush")!;
    expect(roleOf(buildIntent(CONTRACT_BY_KEY.saleFees, flush, LETTERS, {}))).toBeNull();
    const accept = CONTRACT_BY_KEY.letters.fns.find((f) => f.fn === "acceptOwnership")!;
    expect(roleOf(buildIntent(CONTRACT_BY_KEY.letters, accept, LETTERS, {}))).toBe("pendingOwner");
    expect(roleOf({ contractKey: "word", contractName: "$WORD", signature: "approve(address,uint256)", fn: "approve", args: [] })).toBeNull();
  });

  const call = { to: LETTERS as `0x${string}`, data: "0x" as `0x${string}` };
  const reader = (over: Partial<CheckReader> = {}): CheckReader => ({
    role: async () => OWNER,
    dryRun: async () => undefined,
    ...over,
  });

  it("names the wallet that may send, and never passes a read it couldn't make", async () => {
    const intent = keeperIntent(LETTERS);
    const [wrong] = await checkSteps(OTHER, [{ intent, call }], reader());
    expect(wrong.status).toBe("problem");
    expect(wrong.note).toContain(OWNER);
    const [unread] = await checkSteps(OWNER, [{ intent, call }], reader({ role: async () => Promise.reject(new Error("rpc down")) }));
    expect(unread.status).toBe("problem");
    expect(unread.note).toMatch(/Couldn't read/);
  });

  it("dry-runs up to an approve, and says which calls it skipped", async () => {
    const approve: TxIntent = { contractKey: "word", contractName: "$WORD", signature: "approve(address,uint256)", fn: "approve", args: [] };
    const seed: TxIntent = { contractKey: "feeRouter", contractName: "FeeRouter", signature: "seed(uint8,uint256)", fn: "seed", args: [] };
    const dryRun = vi.fn(async () => undefined);
    const out = await checkSteps(OWNER, [{ intent: approve, call }, { intent: seed, call }], reader({ dryRun }));
    expect(out.map((c) => c.status)).toEqual(["ok", "skipped"]);
    expect(dryRun).toHaveBeenCalledTimes(1);
  });

  it("calls a pending or unseen send unsure, never failed", () => {
    expect(verdictOf({ kind: "landed", hash: HASH })).toBe("done");
    expect(verdictOf({ kind: "reverted", hash: HASH })).toBe("failed");
    for (const t of [{ kind: "pending", hash: HASH }, { kind: "unseen", hash: HASH }, { kind: "unknown" }, { kind: "wallet_pending" }] as const) {
      expect(verdictOf(t)).toBe("unsure");
    }
  });

  it("keys a batch by its exact calls", () => {
    const a = { to: LETTERS as `0x${string}`, data: "0x01" as `0x${string}` };
    expect(batchKey([a])).not.toBe(batchKey([{ ...a, data: "0x02" }]));
    expect(batchKey([a])).toBe(batchKey([{ ...a, to: LETTERS.toUpperCase().replace("0X", "0x") as `0x${string}` }]));
  });
});

// --- the button ----------------------------------------------------------------------------------

describe("Execute in wallet", () => {
  it("checks from the connected wallet, sends through the chokepoint, and shows it landed", async () => {
    render(<ExecuteButton intents={[keeperIntent(LETTERS)]} ready />);
    expect(screen.getByText(LETTERS)).toBeTruthy(); // the full target, before anything is sent
    await click(/Execute in wallet/);
    await screen.findByText(/Landed on/);

    expect(client.readContract).toHaveBeenCalledWith(expect.objectContaining({ address: LETTERS, functionName: "owner" }));
    expect(client.call).toHaveBeenCalledWith(expect.objectContaining({ account: OWNER, to: LETTERS }));
    const [sent] = sends();
    const batch = (sent.params as { from: string; chainId: string; calls: { to: string; data: string }[]; capabilities: object }[])[0];
    expect(batch.from).toBe(OWNER);
    expect(batch.chainId).toBe(NETWORK.idHex);
    // The builder code rides in the calldata too (a wallet may drop the optional capability).
    expect(batch.calls).toEqual([
      expect.objectContaining({
        to: LETTERS,
        data: encodeFunctionData({ abi: lettersAbi, functionName: "setPriceKeeper", args: [KEEPER] }) + BUILDER_DATA_SUFFIX.slice(2),
      }),
    ]);
    expect(JSON.stringify(batch.capabilities)).toContain(BUILDER_DATA_SUFFIX.slice(2));
    expect(screen.getByRole("link", { name: /abababab/ }).getAttribute("href")).toBe(`${NETWORK.explorer}/tx/${HASH}`);
    expect(screen.getByRole("button", { name: /Done/ })).toHaveProperty("disabled", true);
  });

  it("names the right wallet at once, before a phrase, and offers to change to it", async () => {
    roleHolder = OTHER;
    const button = () => <ExecuteButton intents={[keeperIntent(LETTERS)]} ready early confirmPhrase="gift" />;
    const { rerender } = render(button());
    await screen.findByText(new RegExp(`Only Letters's owner can send this: ${OTHER}`));
    expect(screen.queryByRole("button", { name: /Execute in wallet/ })).toBeNull();
    await click(/Connect that wallet/);
    expect(disconnectAsync).toHaveBeenCalledTimes(2); // every connection, or wagmi falls back to the other
    account = { address: OTHER, isConnected: true };
    rerender(button());
    screen.getByRole("button", { name: /Execute in wallet/ });
    expect(screen.queryByText(/Only Letters's owner/)).toBeNull();
    expect(sends()).toHaveLength(0);
  });

  it("says nothing before a send on a form that is always on show, then names the wallet, and only for the wrong one", async () => {
    roleHolder = OTHER;
    const button = () => <ExecuteButton intents={[keeperIntent(LETTERS)]} ready />;
    const { rerender } = render(button());
    await act(async () => {});
    expect(client.readContract).not.toHaveBeenCalled();
    await click(/Execute in wallet/);
    await screen.findByRole("button", { name: /Connect that wallet/ });
    await screen.findByText(new RegExp(`Only Letters's owner can send this: ${OTHER}`));
    expect(sends()).toHaveLength(0);
    account = { address: OTHER, isConnected: true };
    rerender(button());
    expect(screen.queryByText(/Only Letters's owner/)).toBeNull();
  });

  it("offers the send when the owner couldn't be read ahead: the check at the send decides", async () => {
    client.readContract.mockRejectedValueOnce(new Error("rpc down"));
    render(<ExecuteButton intents={[keeperIntent(LETTERS)]} ready early />);
    await act(async () => {});
    expect(screen.getByRole("button", { name: /Execute in wallet/ })).toHaveProperty("disabled", false);
  });

  it("never offers to change to a keeper's wallet: that key is the server's", async () => {
    roleHolder = OTHER;
    const def = CONTRACT_BY_KEY.letters;
    const repeg = buildIntent(def, def.fns.find((f) => f.fn === "repegPrices")!, LETTERS, { newPackPriceWord: "1", newRollFeeWord: "1", newDailyFeeWord: "1" });
    render(<ExecuteButton intents={[{ ...repeg, args: repeg.args.map((a) => ({ ...a, value: "1" })) }]} ready early />);
    await click(/Execute in wallet/);
    await screen.findByText(/price keeper can send this/);
    expect(screen.queryByRole("button", { name: /Connect that wallet/ })).toBeNull();
  });

  it("sends nothing when the dry run reverts", async () => {
    dryRunReverts = true;
    render(<ExecuteButton intents={[keeperIntent(LETTERS)]} ready />);
    await click(/Execute in wallet/);
    await screen.findByText(/A dry run reverts/);
    expect(sends()).toHaveLength(0);
  });

  it("locks every button after a send that may still land", async () => {
    callsStatus = { status: 100 }; // the wallet says pending, with no hash
    receipt = null;
    render(
      <>
        <ExecuteButton intents={[keeperIntent(LETTERS)]} ready label="Send one" />
        <ExecuteButton intents={[keeperIntent(WORDS, OTHER)]} ready label="Send two" />
      </>,
    );
    await click(/Send one/);
    await screen.findByText(/Nothing more will be sent from this console until the page is reloaded/);
    expect(screen.getByText(/isn't confirmed yet/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Send two/ })).toHaveProperty("disabled", true);
    await click(/Send two/);
    expect(sends()).toHaveLength(1);

    // "Check again" asks the chain; it sends nothing, and a landing lifts the lock.
    callsStatus = { status: 200, receipts: [{ transactionHash: HASH, status: "0x1" }] };
    receipt = { status: "success" };
    await click(/Check again/);
    await screen.findByText(/Landed on/);
    expect(sends()).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Send two/ })).toHaveProperty("disabled", false);
  });

  it("waits for each transaction to land before the next, on a wallet with no batches", async () => {
    walletMode = "fallback";
    render(<ExecuteButton intents={[keeperIntent(LETTERS), keeperIntent(WORDS)]} ready />);
    await click(/Execute in wallet/);
    await screen.findByText(/Landed on/);
    expect(txSends()).toHaveLength(2);
    expect(client.waitForTransactionReceipt).toHaveBeenCalledTimes(1);
    expect(client.waitForTransactionReceipt).toHaveBeenCalledWith(expect.objectContaining({ hash: `0x${"1".repeat(64)}` }));
    expect(screen.getAllByRole("link")).toHaveLength(2); // both transactions, on the explorer
  });

  it("locks when the wallet throws after the first transaction went out", async () => {
    walletMode = "fallback";
    secondSend = "throws";
    render(
      <>
        <ExecuteButton intents={[keeperIntent(LETTERS), keeperIntent(WORDS)]} ready label="Send both" />
        <ExecuteButton intents={[keeperIntent(WORDS, OTHER)]} ready label="Send other" />
      </>,
    );
    await click(/Send both/);
    await screen.findByText(/part of it may be out/);
    expect(screen.getByRole("button", { name: /Send both/ })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: /Send other/ })).toHaveProperty("disabled", true);
    expect(screen.queryByRole("button", { name: /Check again/ })).toBeNull(); // nothing to trace
    await click(/Send both/);
    await click(/Send other/);
    expect(txSends()).toHaveLength(2);
  });

  it("stops at a reverted step, keeps its link, and lets the batch go again (Bugbot on #372)", async () => {
    walletMode = "fallback";
    receipt = { status: "reverted" };
    client.waitForTransactionReceipt.mockResolvedValueOnce({ status: "reverted" });
    render(
      <>
        <ExecuteButton intents={[keeperIntent(LETTERS), keeperIntent(WORDS)]} ready label="Send both" />
        <ExecuteButton intents={[keeperIntent(WORDS, OTHER)]} ready label="Send other" />
      </>,
    );
    await click(/Send both/);
    await screen.findByText(/1 later call was not sent/);
    expect(txSends()).toHaveLength(1); // the second call never went
    expect(screen.getByText(/A transaction reverted/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /0x11111111/ }).getAttribute("href")).toBe(`${NETWORK.explorer}/tx/0x${"1".repeat(64)}`);
    expect(screen.getByRole("button", { name: /Try again/ })).toHaveProperty("disabled", false);
    expect(screen.getByRole("button", { name: /Send other/ })).toHaveProperty("disabled", false); // nothing is locked
  });

  it("locks, with its link, when a step never lands in time", async () => {
    walletMode = "fallback";
    receipt = null; // still out
    client.waitForTransactionReceipt.mockRejectedValueOnce(new Error("timed out"));
    render(<ExecuteButton intents={[keeperIntent(LETTERS), keeperIntent(WORDS)]} ready />);
    await click(/Execute in wallet/);
    await screen.findByText(/Nothing more will be sent from this console/);
    expect(txSends()).toHaveLength(1);
    expect(screen.getByRole("link", { name: /0x11111111/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Check again/ })).toBeTruthy();
  });

  it("calls a stopped batch failed, not done, when its sent part landed late", async () => {
    walletMode = "fallback";
    client.waitForTransactionReceipt.mockRejectedValueOnce(new Error("timed out")); // landed only after the wait gave up
    render(<ExecuteButton intents={[keeperIntent(LETTERS), keeperIntent(WORDS)]} ready />);
    await click(/Execute in wallet/);
    await screen.findByText(/1 later call was not sent/);
    expect(screen.queryByRole("button", { name: /Done/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Try again/ })).toHaveProperty("disabled", false);
  });

  it("lets a declined batch go again, and says the first calls may stand", async () => {
    walletMode = "fallback";
    secondSend = "declined";
    render(<ExecuteButton intents={[keeperIntent(LETTERS), keeperIntent(WORDS)]} ready />);
    await click(/Execute in wallet/);
    await screen.findByText(/If the wallet had already sent the first calls, they stand/);
    expect(screen.getByRole("button", { name: /Try again/ })).toHaveProperty("disabled", false);
  });

  it("lets a failed send be sent again", async () => {
    callsStatus = { status: 500 };
    render(<ExecuteButton intents={[keeperIntent(LETTERS)]} ready />);
    await click(/Execute in wallet/);
    await screen.findByText(/Sending again is safe/);
    await click(/Try again/);
    expect(sends()).toHaveLength(2);
  });

  it("shows a long phrase whole: the field is as wide as the phrase", async () => {
    render(<ExecuteButton intents={[keeperIntent(LETTERS)]} ready confirmPhrase="setPriceKeeper" />);
    await click(/Execute in wallet/);
    expect(screen.getByText("setPriceKeeper", { selector: "code" })).toBeTruthy();
    const field = screen.getByLabelText("Type setPriceKeeper to confirm") as HTMLInputElement;
    expect(parseInt(field.style.width, 10)).toBeGreaterThanOrEqual("setPriceKeeper".length);
  });

  it("asks for the typed phrase before the wallet opens", async () => {
    render(<ExecuteButton intents={[keeperIntent(LETTERS)]} ready confirmPhrase="seed" />);
    await click(/Execute in wallet/);
    expect(client.readContract).not.toHaveBeenCalled();
    // The phrase is shown in full as text, not only as a placeholder a narrow field can cut off.
    expect(screen.getByText("seed", { selector: "code" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Type seed to confirm"), { target: { value: "seed" } });
    const confirm = screen.getAllByRole("button").find((b) => b.textContent && /confirm/i.test(b.textContent));
    await act(async () => {
      fireEvent.click(confirm!);
    });
    await screen.findByText(/Landed on/);
    expect(sends()).toHaveLength(1);
  });

  it("offers to connect when no wallet is connected", async () => {
    account = { isConnected: false };
    render(<ExecuteButton intents={[keeperIntent(LETTERS)]} ready />);
    await click(/Connect a wallet/);
    expect(openConnectModal).toHaveBeenCalled();
  });
});

// --- changing wallets ------------------------------------------------------------------------------

describe("changing to the right wallet", () => {
  function Gate() {
    const keep = useWalletSwitch();
    const change = useSwitchWallet();
    return account.isConnected || keep ? <button onClick={() => void change()}>the console</button> : <p>the gate</p>;
  }
  const start = async () => {
    const { rerender } = render(<Gate />);
    const go = async (next: typeof account, open: boolean) => {
      account = next;
      modalOpen = open;
      await act(async () => rerender(<Gate />));
    };
    await click(/the console/);
    await go({ isConnected: false }, false);
    expect(openConnectModal).toHaveBeenCalledTimes(1);
    screen.getByText("the console"); // still up, with what was typed in it
    await go({ isConnected: false }, true);
    return go;
  };
  beforeEach(() => {
    modalOpen = false;
  });

  it("opens the wallet list by itself and keeps the console up until one connects", async () => {
    const go = await start();
    await go({ address: OTHER, isConnected: true }, false);
    screen.getByText("the console");
    await go({ isConnected: false }, false); // a later disconnect is the ordinary one
    screen.getByText("the gate");
  });

  it("goes back to the gate when the list is closed with no wallet chosen", async () => {
    const go = await start();
    await go({ isConnected: false }, false);
    screen.getByText("the gate");
  });

  it("changes nothing when the wallet can't be disconnected", async () => {
    disconnectAsync.mockRejectedValueOnce(new Error("no"));
    const { rerender } = render(<Gate />);
    await click(/the console/);
    account = { isConnected: false };
    rerender(<Gate />);
    screen.getByText("the gate");
    expect(openConnectModal).not.toHaveBeenCalled();
  });
});
