// Reads run-sheet.md into the data the page renders. No dependencies: build.mjs and
// tests/mainnet-run-sheet.test.ts both import it, so the page and the test read the same thing.
//
// The format is written up in README.md ("How run-sheet.md is written"). In short:
//   front matter  title, lede, deadline, deadline-label, storage
//   ```values     KEY | kind | value or step id | label | group
//   ```wallets    label | address
//   ## n. Title {#id}       a section (station); `- later: yes` folds it
//   ### Title {#id}         a step; its first lines are `- key: value` metadata
//   ```sh label="Run" needs="A B"   a command block

export const WHO = {
  you: "You",
  deployer: "Deployer signs",
  ledger: "Ledger signs",
  claude: "Claude",
  read: "Read-only",
};

/** Build status: how far each step has come before the day. Ticks on the day live in the page. */
export const STATUS = {
  open: "Open decision",
  decided: "Decided",
  draft: "Draft",
  checked: "Checked against the code",
  rehearsed: "Rehearsed on a fork",
};

const KINDS = ["fixed", "addr", "hash", "uint", "text"];
const STEP_KEYS = ["who", "status", "source", "expect", "warn", "input", "choice", "only-if", "decided", "paste", "later"];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Inline Markdown: `code`, **bold**, *italic*, [text](https://…). Everything else is escaped. */
export function inline(s) {
  const parts = s.split(/(`[^`]+`)/g);
  return parts
    .map((p) => {
      if (/^`[^`]+`$/.test(p)) return "<code>" + esc(p.slice(1, -1)) + "</code>";
      return esc(p)
        .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
        .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>")
        .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
    })
    .join("");
}

/** Block Markdown: paragraphs and `- ` lists, separated by blank lines. */
export function block(lines) {
  const out = [];
  let para = [];
  const flush = () => {
    if (!para.length) return;
    if (para.every((l) => /^\s*- /.test(l) || /^\s{2,}\S/.test(l))) {
      const items = [];
      para.forEach((l) => (/^\s*- /.test(l) ? items.push(l.replace(/^\s*- /, "")) : (items[items.length - 1] += " " + l.trim())));
      out.push("<ul>" + items.map((x) => "<li>" + inline(x) + "</li>").join("") + "</ul>");
    } else out.push("<p>" + inline(para.join(" ").trim()) + "</p>");
    para = [];
  };
  for (const l of lines) {
    if (!l.trim()) flush();
    else para.push(l);
  }
  flush();
  return out.join("");
}

function attrs(s) {
  const o = {};
  for (const m of s.matchAll(/([\w-]+)="([^"]*)"/g)) o[m[1]] = m[2];
  return o;
}

const heading = (l, hashes) => {
  const m = l.match(new RegExp("^" + hashes + " (.+?)(?:\\s*\\{#([a-z0-9-]+)\\})?\\s*$"));
  return m ? { title: m[1].trim(), id: m[2] } : null;
};

/** Splits on headings outside code fences. */
function chunks(lines) {
  const out = [{ kind: "pre", head: null, lines: [] }];
  let fence = false;
  for (const l of lines) {
    if (/^```/.test(l)) fence = !fence;
    if (!fence && /^## /.test(l)) out.push({ kind: "sec", head: l, lines: [] });
    else if (!fence && /^### /.test(l)) out.push({ kind: "step", head: l, lines: [] });
    else out[out.length - 1].lines.push(l);
  }
  return out;
}

/** Leading `- key: value` lines (and a choice's nested `  - v: label — note` lines). */
function metadata(lines) {
  const meta = {};
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  let lastKey = null;
  for (; i < lines.length; i++) {
    const l = lines[i];
    const m = l.match(/^- ([a-z-]+):\s*(.*)$/);
    if (m && STEP_KEYS.includes(m[1])) {
      lastKey = m[1];
      if (m[1] === "choice") meta.choice = { key: m[2].trim(), opts: [] };
      else meta[m[1]] = m[2].trim();
      continue;
    }
    // A choice's option: `  - id: Label — note`. A `*` after the id marks the option decided.
    const opt = l.match(/^ {2}- ([a-z0-9-]+)(\*?):\s*(.+)$/);
    if (opt && lastKey === "choice") {
      const [label, note = ""] = opt[3].split(/\s+—\s+/);
      meta.choice.opts.push([opt[1], label.trim(), note.trim(), opt[2] === "*"]);
      continue;
    }
    // A continuation line of the previous value (indented two spaces).
    if (/^ {2}\S/.test(l) && lastKey && lastKey !== "choice") {
      meta[lastKey] += " " + l.trim();
      continue;
    }
    break;
  }
  return { meta, rest: lines.slice(i) };
}

/** Body prose and command blocks, in order; prose goes to `b`, blocks to `blocks`. */
function body(lines) {
  const prose = [];
  const blocks = [];
  let cur = null;
  for (const l of lines) {
    const f = l.match(/^```(\w[\w-]*)?\s*(.*)$/);
    if (f && !cur) {
      cur = { lang: f[1] || "", attrs: attrs(f[2] || ""), code: [] };
      continue;
    }
    if (f && cur) {
      if (cur.lang === "sh") {
        const blk = {
          l: cur.attrs.label || "Run",
          needs: (cur.attrs.needs || "").split(/\s+/).filter(Boolean),
          // `optional="KEY"`: a value the block may run without (it becomes "" and blocks nothing).
          optional: (cur.attrs.optional || "").split(/\s+/).filter(Boolean),
          // `choices="key"`: the block gets CHOICE_KEY="option" ("" while undecided), so a script can tell
          // "left for later" from "deployed but not pasted".
          choices: (cur.attrs.choices || "").split(/\s+/).filter(Boolean),
          code: cur.code.join("\n"),
        };
        // `include="check.sh"`: build.mjs fills the block from that file in this folder.
        if (cur.attrs.include) blk.include = cur.attrs.include;
        blocks.push(blk);
      } else prose.push("<pre><code>" + esc(cur.code.join("\n")) + "</code></pre>", "");
      cur = null;
      continue;
    }
    if (cur) cur.code.push(l);
    else prose.push(l);
  }
  if (cur) throw new Error("A code fence is never closed.");
  // Raw <pre> lines pass through untouched; everything else is Markdown.
  const html = [];
  let md = [];
  for (const l of prose) {
    if (l.startsWith("<pre><code>")) {
      html.push(block(md), l);
      md = [];
    } else md.push(l);
  }
  html.push(block(md));
  return { b: html.join(""), blocks };
}

function table(lines, cols) {
  return lines
    .filter((l) => l.trim() && !l.trim().startsWith("#"))
    .map((l) => {
      const cells = l.split("|").map((c) => c.trim());
      while (cells.length < cols) cells.push("");
      return cells;
    });
}

export function parseRunSheet(text) {
  let lines = text.replace(/\r\n/g, "\n").split("\n");
  const meta = {};
  if (lines[0] === "---") {
    const end = lines.indexOf("---", 1);
    for (const l of lines.slice(1, end)) {
      const m = l.match(/^([\w-]+):\s*(.*)$/);
      if (m) meta[m[1]] = m[2].trim();
    }
    lines = lines.slice(end + 1);
  }

  const values = [];
  const wallets = [];
  const sections = [];
  for (const c of chunks(lines)) {
    if (c.kind === "pre") {
      let fence = null;
      for (const l of c.lines) {
        const f = l.match(/^```(\w[\w-]*)?/);
        if (f && !fence) { fence = { lang: f[1] || "", lines: [] }; continue; }
        if (f && fence) {
          if (fence.lang === "values")
            table(fence.lines, 5).forEach(([key, kind, src, label, group]) => values.push({ key, kind, src, label, group }));
          if (fence.lang === "wallets") table(fence.lines, 2).forEach(([label, addr]) => wallets.push({ label, addr }));
          fence = null;
          continue;
        }
        if (fence) fence.lines.push(l);
      }
      continue;
    }
    if (c.kind === "sec") {
      const h = heading(c.head, "##");
      const m = h && h.title.match(/^(\d+)\.\s+(.+)$/);
      if (!h || !m || !h.id) throw new Error(`A section heading needs "## n. Title {#id}": ${c.head}`);
      const { meta: sm, rest } = metadata(c.lines);
      sections.push({ id: h.id, n: Number(m[1]), t: m[2], p: block(rest).replace(/^<p>|<\/p>$/g, ""), later: sm.later === "yes", steps: [] });
      continue;
    }
    const h = heading(c.head, "###");
    if (!h || !h.id) throw new Error(`A step heading needs "### Title {#id}": ${c.head}`);
    const sec = sections[sections.length - 1];
    if (!sec) throw new Error(`A step comes before any section: ${c.head}`);
    const { meta: m, rest } = metadata(c.lines);
    const { b, blocks } = body(rest);
    const step = { id: h.id, t: h.title, who: m.who, status: m.status, source: m.source || "", sourceHtml: inline(m.source || ""), b, blocks };
    if (m.paste) step.paste = m.paste;
    if (m.expect) step.ex = inline(m.expect);
    if (m.warn) step.warn = inline(m.warn);
    if (m.decided) step.decided = inline(m.decided);
    if (m.input) {
      const [key, label] = m.input.split("|").map((x) => x.trim());
      step.input = { key, label };
    }
    if (m.choice) step.choice = m.choice;
    if (m["only-if"]) {
      const [key, v] = m["only-if"].split("=").map((x) => x.trim());
      step.onlyIf = { key, v };
    }
    sec.steps.push(step);
  }
  if (meta.lede) meta.ledeHtml = inline(meta.lede);
  return { meta, values, wallets, sections, status: STATUS };
}

/** Every rule the page relies on. Returns a list of problems; empty means the sheet is sound. */
export function validate(sheet) {
  const bad = [];
  const ids = new Set();
  const valueKeys = new Map(sheet.values.map((v) => [v.key, v]));
  const choices = new Map();
  const stepNums = new Map();
  for (const v of sheet.values) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(v.key)) bad.push(`value ${v.key}: a key is a shell variable name`);
    if (!KINDS.includes(v.kind)) bad.push(`value ${v.key}: kind "${v.kind}" is not one of ${KINDS.join(", ")}`);
    if (!v.label) bad.push(`value ${v.key}: no label`);
  }
  for (const w of sheet.wallets) if (!/^0x[0-9a-fA-F]{40}$/.test(w.addr) && w.addr !== "open") bad.push(`wallet "${w.label}": "${w.addr}" is not an address or "open"`);
  for (const sec of sheet.sections) {
    if (ids.has(sec.id)) bad.push(`section id ${sec.id} is used twice`);
    ids.add(sec.id);
    sec.steps.forEach((st, i) => {
      stepNums.set(st.id, `${sec.n}.${i + 1}`);
      if (ids.has(st.id)) bad.push(`step id ${st.id} is used twice`);
      ids.add(st.id);
      if (!WHO[st.who]) bad.push(`step ${st.id}: who "${st.who}" is not one of ${Object.keys(WHO).join(", ")}`);
      if (!STATUS[st.status]) bad.push(`step ${st.id}: status "${st.status}" is not one of ${Object.keys(STATUS).join(", ")}`);
      if (!st.source) bad.push(`step ${st.id}: no source (cite the doc item it comes from)`);
      if (st.status === "open" && !st.choice && !st.input && !st.b) bad.push(`step ${st.id}: an open decision says what is to decide`);
      if (st.status === "decided" && !st.decided) bad.push(`step ${st.id}: a decided step says what was decided (- decided:)`);
      if (st.paste && !sheet.values.some((v) => v.group === st.paste)) bad.push(`step ${st.id}: paste "${st.paste}" names no group in the values`);
      if (st.choice) {
        if (st.choice.opts.length < 2) bad.push(`step ${st.id}: a choice needs two options`);
        if (st.choice.opts.filter((o) => o[3]).length > 1) bad.push(`step ${st.id}: only one option can be marked decided (*)`);
        if (st.status === "decided" && !st.choice.opts.some((o) => o[3])) bad.push(`step ${st.id}: a decided choice marks its option with *`);
        choices.set(st.choice.key, st.choice.opts.map((o) => o[0]));
      }
      if (st.input) {
        const v = valueKeys.get(st.input.key);
        if (!v || v.kind === "fixed") bad.push(`step ${st.id}: input ${st.input.key} is not a fill-in value`);
        else if (v.src !== st.id) bad.push(`step ${st.id}: value ${st.input.key} names step "${v.src}" as its source`);
      }
      for (const b of st.blocks) for (const k of [...b.needs, ...b.optional]) if (!valueKeys.has(k)) bad.push(`step ${st.id}: block "${b.l}" needs ${k}, which is not in the values`);
    });
  }
  for (const sec of sheet.sections)
    for (const st of sec.steps) {
      for (const b of st.blocks) for (const k of b.choices) if (!choices.has(k)) bad.push(`step ${st.id}: block "${b.l}" reads choice ${k}, which no step offers`);
      if (st.onlyIf && !(choices.get(st.onlyIf.key) || []).includes(st.onlyIf.v)) bad.push(`step ${st.id}: only-if ${st.onlyIf.key}=${st.onlyIf.v} matches no choice option`);
    }
  for (const v of sheet.values) if (v.kind !== "fixed" && !stepNums.has(v.src)) bad.push(`value ${v.key}: its source step "${v.src}" does not exist`);
  return bad;
}

/** What may never be in this public folder: the artifact's link, a home path, a key, or a seed. */
export const NEVER = [
  [/claude\.ai\/(code\/)?artifact\//i, "an artifact link (find the page by its title instead)"],
  [/\/Users\/[a-z]/i, "a home folder path (write ~ instead)"],
  [/0x[0-9a-fA-F]{64}(?![0-9a-fA-F])/, "a 32-byte hex value (a key, a seed, a head, or a root: the page takes those as input)"],
  [/\b(seed phrase|mnemonic)\s*[:=]/i, "a seed phrase"],
];
