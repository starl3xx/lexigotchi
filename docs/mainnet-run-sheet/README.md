# The mainnet run sheet

The step-by-step page the owner works down to deploy Lexigotchi on Base mainnet (planned for
Tuesday 2026-12-22, `src/lib/betaCampaign.ts`). It is built like the Sepolia run sheet of
2026-12-02: who acts on each step, commands that carry the day's values, the result each should
print, and one script for every onchain check. This folder holds its steps. The page is built from
them.

**It is not the list of what mainnet ships.** That stays in `docs/next-redeploy.md`, the one list
(`CLAUDE.md`). This sheet turns that list into the day's order and commands. Each step cites the
item it comes from (`- source:`), so when an item there changes, the step changes in the same PR.

## What is here

| File | What it is |
| --- | --- |
| `run-sheet.md` | **The steps.** The only file to change for content. |
| `check.sh` | The onchain checks after the deploy. One block on the page includes it. |
| `rehearse.mjs` | Runs the sheet's command blocks, in order, against a local fork of Base mainnet. It sends nothing to the real chain. Run it again when a contract, a deploy script, or a block changes. |
| `page.html` | The page itself, with no steps in it. Change it only to change how the page works. |
| `build.mjs`, `parse.mjs` | Read `run-sheet.md` and write the page. |
| `tests/mainnet-run-sheet.test.ts` | Holds the format, the cited files, the public-folder rules, and `bash -n` on every block. |

## Two kinds of state

1. **How ready each step is** lives in `run-sheet.md` and changes by PR. Any agent can read it
   here, with no access to the page. Each step has one status:
   - `open`: a decision the owner has not made. The step says what is to decide.
   - `decided`: the owner decided. `- decided:` says what, when, and in whose words. A decided
     choice marks its option with `*`.
   - `draft`: written from the docs. Its names and values are not yet checked against the code.
   - `checked`: every name, signature, address, and count in it was read from the current code.
   - `rehearsed`: every command block ran on a fork of Base mainnet and printed what `- expect:`
     says. `rehearse.mjs` does it. **Nothing short of this runs on the day.** The page marks every other block "Not
     rehearsed yet".
2. **Progress on the day** (ticks, choices, pasted addresses and hashes) lives on the page, in its
   store, as the document `run/state`:
   `{ "done": { "<step id>": true }, "v": { "<VALUE KEY>": "0x…" }, "choice": { "<choice key>": "<option id>" } }`.
   A `null` is a cleared key (an untick or an emptied box): the page saves only the keys it
   changed, with `update`, which cannot delete a field. Count only `true` as done.
   A Claude Code session on the owner's account reads it with the `ArtifactData` tool (`get`, path
   `run/state`). An agent without that tool asks the owner which step is next.

   A step's id is its key in `done`, and value keys and choice keys are keys in `v` and `choice`.
   **Never rename any of them once the owner has used the page**: the saved tick, value, or choice
   would be lost. Add, reorder, and reword freely.

   **What the owner chooses or pastes on the page reaches the repository only through an agent.**
   When `run/state` holds a choice for an open decision, or a wallet address, the next agent that
   reads it writes it into `run-sheet.md` by PR: the choice's option marked `*` and the step
   `decided`, or the address as a `fixed` value. Otherwise agents without the page see "open"
   forever. Never copy a pasted hash (the head or the root) into this folder: the page keeps those.

## Finding the page

It is a private page in the owner's claude.ai artifacts, titled **Lexigotchi mainnet run sheet**.
A session with the `Artifact` tool finds it with `list` and that title. Its link is never written
in this repository (the repository is public), and neither is anything below.

## Updating it

1. On a branch: change `run-sheet.md` (and `check.sh` if a check changes). Then
   `npm run run-sheet:build` (it prints any problem) and
   `npx vitest run tests/mainnet-run-sheet.test.ts tests/next-redeploy.test.ts`.
2. Open the PR as usual. It needs no tester note: nothing players see changes.
3. After it merges, rebuild the page from main and republish it to the same artifact:
   `npm run run-sheet:build -- --out <a scratch folder>/mainnet-run-sheet.html`, read the live
   artifact, then publish the file to its link with the same title. Leave `capabilities` out of
   the call, so the page keeps its store; ticks live there and survive every republish.
   An agent that cannot publish says so in its PR, and the owner's Claude session republishes.

## Never in this folder

The page's link; where any key is kept; a private key, a seed, a seed phrase, or the answer chain's
head or the reserve root (the page takes those as input on the day); a reserved set's name or
words; a player's details; a home folder path (write `~`). The test catches some of these. The
rest rests on this rule.

## How `run-sheet.md` is written

- **Front matter:** `title` (keep it: agents find the page by it), `lede`, `deadline` (an ISO time
  the clock counts down to), `deadline-label`, `updated`, and `storage` (this browser's fallback
  key).
- **Values,** in a ```` ```values ```` block, one per line: `KEY | kind | source | label | group`.
  `kind` is `fixed` (the source is the value itself: a public address or a command), `addr`,
  `hash`, or `uint` (filled in on the page; the source is the id of the step that fills it), or `text`. A block
  that needs a value starts with `KEY="…"`, or with a "missing" line until it is filled. `group`
  lets a step's `- paste:` read a script's log: each value in the group is found by its label, as
  the script prints it.
- **Wallets,** in a ```` ```wallets ```` block: `label | address`, or `label | open` while it is
  not chosen.
- **A section** (a station on the route): `## n. Title {#id}`, then a one-line intro.
  `- later: yes` folds it and leaves it out of the day's count.
- **A step:** `### Title {#id}`, then metadata lines, then the body (Markdown paragraphs and `- `
  lists) and its command blocks. Metadata: `- who:` (`you`, `deployer`, `ledger`, `claude`,
  `read`), `- status:`, `- source:` (the doc items, with paths in backticks), and as needed
  `- expect:`, `- warn:`, `- decided:`, `- input: KEY | label`, `- paste: group`,
  `- only-if: choicekey=option`, and `- choice: key` with options on the lines under it as
  `  - id: Label — note` (add `*` after the id of the decided option).
- **A command block:** a ```` ```sh ```` fence with `label="…"`, `needs="KEY KEY"` (each value it
  cannot run without), `optional="KEY"` (a value it may run without: it is `""` until filled, and
  the script must test it, as `check.sh` does with `isaddr`), `choices="key"` (the block gets
  `CHOICE_KEY="option"`, or `""` while undecided, so a script can tell "left for later" from
  "deployed but not pasted"), or
  `include="check.sh"` to take its text from a file here. **No comment in a block** (a `#` that
  starts a word): the owner pastes into zsh, which by default runs a `#` line as a command
  (backticks in it would run too). The test refuses one. Any block that sends a transaction is one
  shell command (a prompt would eat the next pasted line), and any step that could send twice
  reads the chain first.
