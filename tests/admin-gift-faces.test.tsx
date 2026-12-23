// @vitest-environment jsdom
/**
 * "Gift a card face" (lib/admin/giftFaces, components/admin/GiftFacesCard). What is pinned: a wallet
 * that has the face is never sent a second, one that can't take it never blocks the rest, a read that
 * fails sends nothing, and a list changed after its check must be checked again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BaseError, decodeFunctionData, ExecutionRevertedError } from "viem";
import { cosmeticsAbi } from "@/lib/onchain/abis";
import { checkGift, GIFT_BATCH, giftChoices, giftIntent, parseRecipients, type GiftReader } from "@/lib/admin/giftFaces";
import { validateIntent, type TxIntent } from "@/lib/admin/tx";
import { NETWORK } from "@/lib/onchain/network";

const w = (n: number) => `0x${n.toString(16).padStart(40, "0")}` as `0x${string}`;
const COSMETICS = w(0xc05);
const OWNER = w(0x0a);

/** A Cosmetics contract: who holds the face, and who can't take it. */
function chain(o: { held?: string[]; refuses?: string[]; readFails?: boolean; callFails?: boolean } = {}) {
  const calls: { account: string; to: string; recipients: readonly string[]; id: bigint }[] = [];
  const client: GiftReader = {
    readContract: async ({ functionName, args }) => {
      if (o.readFails) throw new Error("the RPC is down");
      if (functionName === "owner") return OWNER;
      return (args![0] as string[]).map((a) => (o.held?.includes(a) ? 1n : 0n));
    },
    call: async ({ account, to, data }) => {
      const { args } = decodeFunctionData({ abi: cosmeticsAbi, data });
      const recipients = (args![0] as string[]).map((a) => a.toLowerCase());
      calls.push({ account, to, recipients, id: args![1] as bigint });
      if (o.callFails) throw new BaseError("HTTP request failed.");
      if (recipients.some((r) => o.refuses?.includes(r))) throw new BaseError("call failed", { cause: new ExecutionRevertedError({}) });
      return { data: "0x" };
    },
  };
  return { client, calls };
}

const ITEMS = [
  { id: 1, maxSupply: 0, name: "Outer Space", kind: "scene", art: "space" },
  { id: 2, maxSupply: 25, name: "Sea Floor", kind: "scene", art: "seafloor" },
  { id: 7, maxSupply: 0, name: "Collector’s case", kind: "case", art: null },
  { id: 8, maxSupply: 0, name: null, kind: null, art: null },
];

describe("the rules", () => {
  it("offer the bonus faces and every Shop face, and nothing that isn't a face", () => {
    expect(giftChoices(ITEMS).map((c) => [c.id, c.name, c.from, c.maxSupply])).toEqual([
      [1001, "Holidays 2026", "bonus", 0],
      [1002, "New Year 2027", "bonus", 0],
      [1, "Outer Space", "shop", 0],
      [2, "Sea Floor", "shop", 25],
    ]);
  });

  it("read a paste in any shape, each wallet once, and name what isn't a wallet", () => {
    expect(parseRecipients(`["${w(1)}", "${w(2)}"]\n${w(3)},${w(1)} ${w(2)};`)).toEqual({ wallets: [w(1), w(2), w(3)], repeats: 2, bad: [] });
    const good = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    const mistyped = good.replace("fCD6", "FCD6"); // its capitals no longer match
    expect(parseRecipients(`${good} ${mistyped} name.eth 0x123 ${w(0)}`)).toEqual({ wallets: [good.toLowerCase()], repeats: 0, bad: [mistyped, "name.eth", "0x123", w(0)] });
    expect(parseRecipients("  \n ")).toEqual({ wallets: [], repeats: 0, bad: [] });
  });

  it("leave out who has it and who can't take it, asking as the contract's owner", async () => {
    const { client, calls } = chain({ held: [w(2)], refuses: [w(4)] });
    expect(await checkGift(client, { cosmetics: COSMETICS, id: 1001, wallets: [w(1), w(2), w(3), w(4)] })).toEqual({ held: [w(2)], refuses: [w(4)], send: [w(1), w(3)] });
    expect(calls.every((c) => c.account === OWNER && c.to === COSMETICS && c.id === 1001n)).toBe(true);
    expect(calls.flatMap((c) => c.recipients)).not.toContain(w(2));
  });

  it("throw when a read or a dry run fails for any other reason than a refusal", async () => {
    for (const o of [{ readFails: true }, { callFails: true }]) {
      await expect(checkGift(chain(o).client, { cosmetics: COSMETICS, id: 1, wallets: [w(1)] })).rejects.toThrow();
    }
  });

  it("send one transaction of a hundred wallets at most, so a send never lands in part", () => {
    const wallets = Array.from({ length: GIFT_BATCH + 1 }, (_, i) => w(i + 1));
    const intent = giftIntent(COSMETICS, 1001, wallets)!;
    expect(validateIntent(intent)).toEqual([]);
    expect(parseRecipients(intent.args[0].value).wallets).toEqual(wallets.slice(0, GIFT_BATCH));
    expect(giftIntent(COSMETICS, 1001, [])).toBeNull();
  });
});

// --- the card -----------------------------------------------------------------------------------

let reader: GiftReader;
vi.mock("@/lib/onchain/reads", () => ({ getPublicClient: () => reader }));
vi.mock("@/components/admin/useDeployments", () => ({ useDeployments: () => ({ chainId: NETWORK.id, contracts: { cosmetics: COSMETICS } }) }));
let settle: (step: string) => void = () => {};
let busy = false;
vi.mock("@/components/admin/useAdminExecute", () => ({ useConsoleBusy: () => busy }));
vi.mock("@/components/admin/ExecuteButton", () => ({
  ExecuteButton: ({ intents, confirmPhrase, onSettled }: { intents: TxIntent[]; confirmPhrase: string; onSettled: (step: string) => void }) => {
    settle = onSettled;
    return <div data-testid="send" data-phrase={confirmPhrase}>{intents.map((i) => `${i.args[1].value}:${i.args[0].value}`).join("|")}</div>;
  },
}));

describe("the card", () => {
  beforeEach(() => {
    busy = false;
  });
  afterEach(cleanup);
  const open = async () => {
    const { GiftFacesCard } = await import("@/components/admin/GiftFacesCard");
    const card = () => <GiftFacesCard items={ITEMS} loading={false} reload={() => {}} />;
    const { rerender } = render(card());
    screen.getByRole("option", { name: "Outer Space (Shop item 1)" });
    return () => rerender(card());
  };
  const fill = (face: string, wallets: string) => {
    fireEvent.change(screen.getByRole("combobox"), { target: { value: face } });
    fireEvent.change(screen.getByPlaceholderText(/0x/), { target: { value: wallets } });
  };
  const check = () => fireEvent.click(screen.getByRole("button", { name: /Check the wallets/ }));

  it("sends nothing before a check, then only who is left, and asks again when the list or face changes", async () => {
    reader = chain({ held: [w(2)] }).client;
    await open();
    fill("1", `${w(1)}\n${w(2)}`);
    expect(screen.queryByTestId("send")).toBeNull();
    check();
    expect((await screen.findByTestId("send")).textContent).toBe(`1:[${w(1)}]`);
    expect(screen.getByTestId("send").dataset.phrase).toBe("gift");
    screen.getByText(/1 wallet left out: has it already/);
    fill("1001", `${w(1)}\n${w(2)}`);
    expect(screen.queryByTestId("send")).toBeNull();
  });

  it("offers no send when the check fails, and can't check a list with a bad address", async () => {
    reader = chain({ readFails: true }).client;
    await open();
    fill("1001", w(1));
    check();
    await screen.findByText(/couldn’t be checked/);
    expect(screen.queryByTestId("send")).toBeNull();
    fill("1001", `${w(1)} vitalik.eth`);
    expect((screen.getByRole("button", { name: /Check the wallets/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("keeps a landed send in view, and counts its wallets as having the face though the read is behind", async () => {
    reader = chain().client; // still says nobody has it
    await open();
    fill("1001", w(0x51));
    check();
    await screen.findByTestId("send");
    settle("done");
    await waitFor(() => screen.getByText(/Nobody on this list is left/));
    expect(screen.getByTestId("send").textContent).toBe(`1001:[${w(0x51)}]`);
    fill("1001", `${w(0x51)} ${w(0x52)}`);
    check();
    await waitFor(() => expect(screen.getByTestId("send").textContent).toBe(`1001:[${w(0x52)}]`));
  });

  it("offers a failed send again: one transaction that failed gave nobody anything", async () => {
    reader = chain().client;
    await open();
    fill("1001", w(0x61));
    check();
    await screen.findByTestId("send");
    settle("failed");
    await waitFor(() => screen.getByText(/goes to 1 wallet/));
    expect(screen.getByTestId("send").textContent).toBe(`1001:[${w(0x61)}]`);
  });

  it("locks the list and the check while a send may still land", async () => {
    reader = chain().client;
    const again = await open();
    fill("1001", w(1));
    busy = true;
    again();
    expect((screen.getByPlaceholderText(/0x/) as HTMLTextAreaElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: /Check the wallets/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "1" } });
    expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe("1001");
  });
});
