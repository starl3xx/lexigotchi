# Lexigotchi Ecosystem & AEO Distribution Pack

Ready-to-submit directory listings, community launch copy, verified Base mainnet contract addresses, and Answer Engine Optimization (AEO) verification checklists for **Lexigotchi** (`https://lexigotchi.fun`), built by **starl3xx** (`Starl3xx Labs LLC`).

All public copy below follows Lexigotchi house copy rules: curly apostrophes, zero em dashes, “onchain” as one word, and plain player language.

---

## 1. Core Facts & Verified URLs

- **Name:** Lexigotchi
- **Short tagline (54 chars):** Raise your letters. Spell your words. Own the dictionary.
- **One-liner (108 chars):** A word-pet game on Base: collect living letters, raise them to UPPERCASE, and own 1-of-1 dictionary words.
- **Website:** `https://lexigotchi.fun`
- **Game app:** `https://lexigotchi.fun/play`
- **Public Dictionary explorer:** `https://lexigotchi.fun/dictionary`
- **Daily Jackpot archive & RSS:** `https://lexigotchi.fun/daily` and `https://lexigotchi.fun/daily/feed.xml`
- **Player docs:** `https://lexigotchi.fun/docs`
- **LLM index:** `https://lexigotchi.fun/llms.txt`
- **Sitemap:** `https://lexigotchi.fun/sitemap.xml`
- **X (Twitter):** `https://x.com/lexigotchi` (`@lexigotchi`)
- **Builder:** `starl3xx` (`https://x.com/starl3xx`)
- **GitHub:** `https://github.com/starl3xx/lexigotchi`
- **Sibling game ($WORD universe):** `https://letshaveaword.fun` (Let’s Have A Word!)
- **Base App ID:** `697a5813c6a03f3fe39cb728`
- **Categories:** Games, Onchain Word Game, Collectibles, Social / Mini App
- **Chain:** Base Mainnet (Chain ID `8453`)

---

## 2. Verified Base Mainnet Contracts (`config/deployments.json`)

Deployed `2026-12-23` starting at block `73987259`.

| Contract | Base Mainnet Address | Role |
| --- | --- | --- |
| `$WORD` Token (ERC-20) | `0x304e649e69979298bd1aee63e175adf07885fb4b` | Shared game token across Lexigotchi & Let’s Have A Word! |
| `Letters` (ERC-1155) | `0xA4b2b360Ca23DC86236342C0C1e144E0B1D7219f` | 52 living letters (a–z lowercase, A–Z UPPERCASE), free starter packs & daily letters |
| `Words` (ERC-721) | `0x9DB7dF19728Ea1F3CA5baDF72E803985e8025947` | One-of-one 5-letter dictionary word cards (4,382 total dictionary words) |
| `Rolls` | `0xD22b618122Ec072373097f2Fd40A94eb03039e2B` | Commit-reveal letter raising with rising pity odds (up to 85%, zero burn on miss) |
| `Staking` | `0xBe690832564dBb5534EB83B210d80652579fE377` | Daily waking, awake/sleepy/asleep care states, jackpot & daily pool eligibility |
| `Prestige` | `0x1b66168f2e891e46fCeEe1F590436724C5E850Be` | Word ascension ladder (Gilded 1–4 up to Holographic 5) |
| `AnswerChain` | `0x390C578fBE7d7d46296062697eD92a3916082cE0` | Pre-committed hash chain of daily secret words |
| `Jackpot` | `0xE42fDD03Cf393E2Ef84614045Fd35A38EEec582d` | Daily draw and rolling $WORD jackpot pot |
| `YieldDistributor` | `0x4f72c30E3C0B2eb9077FA923993A208B543d5166` | Merkle-proven daily $WORD rewards pool payouts |
| `Bounty` | `0x8eB2F0bBCC83b9D262168cF5f9DfDE7e42F2De00` | Weekly themed word bounty pool |
| `FeeRouter` | `0xE4F6C859EaD445C58D08aC56BAC149c4FbDc9A87` | Splits game fees between Rewards Pool, Jackpot, Bounty, and Treasury |
| `SaleFees` | `0xD319e230FB0BEbC9206072A6572775d31195CEab` | Seaport secondary market fee collector |
| `Shop` | `0xac990a9D855789E505C30B3706b06B2abA754e40` | Card faces & Collector’s Cases (USDC on Base) |
| `Cosmetics` | `0xa9adb42b0c0C099dC79314472EbC061D536BD633` | Hand-drawn card faces & limited seasonal editions |
| `ItemFees` | `0xA9fC4340E020BF88D90506540C61d2a017bC4fB1` | One-time Collector’s Case authentication fee router |
| `Letterpress` | `0x4623c43DabeF9dEc2d136520f8C2AeAd070BcBeF` | 48-hour weekend forge turning 5 loose lowercase letters into a guaranteed Grail |

---

## 3. Directory Submissions

### A. Base Ecosystem Directory (`base.org/ecosystem`) & Base Builder Grants
- **Short description (156 chars):**
  Collect living letters on Base, raise them to UPPERCASE, and lock five into a 1-of-1 dictionary word card. Wake your words daily to stay in the jackpot.
- **Extended description:**
  Lexigotchi is an onchain word-pet and dictionary-collecting game built on Base in the $WORD universe alongside Let’s Have A Word!. Players collect 52 living letter characters (a–z, A–Z), raise lowercase letters to UPPERCASE with commit-reveal rolls and rising pity odds (never losing a letter on a miss), and combine five letters into a one-of-one 5-letter English word card that nobody else can own. Staked words stay in the running for a pre-committed daily $WORD jackpot and weekly themed bounties, and players can trade loose letters or whole words peer-to-peer on a Seaport market.
- **Base-native highlights (for Builder Grants):**
  - Full Base Mainnet contract suite (16 verified contracts, open-source repository).
  - Gasless onboarding via Base Paymaster for smart wallets (Coinbase Smart Wallet / Base Account) across starter packs, daily letters, claims, staking, and daily free wakes.
  - Built-in Coinbase Onramp for ETH and USDC on Base directly inside the wallet sheet.
  - Native Farcaster Mini App & Base App support (`base:app_id`, Quick Auth, Mini App SDK embeds).
  - Zero-cookie privacy architecture with public SSR `/dictionary`, `/daily`, and `/c/[address]` collector pages.

### B. Farcaster Mini Apps & Base App Featured
- **Manifest URL:** `https://lexigotchi.fun/.well-known/farcaster.json`
- **Mini App home URL:** `https://lexigotchi.fun/play`
- **Pitch:**
  Daily 30-second habit loop built natively for Farcaster and Base App. Verified Farcaster accounts unlock a free 5-letter starter pack plus 10 free daily letters, gasless smart-wallet actions, rich 3:2 live card embeds on every word (`/s/<word>`) and collector profile (`/c/<handle>`), and a shared `$WORD` ecosystem with Let’s Have A Word! (holding an LHAW Wordmark unlocks the `$WORD Nerd` medallion in Lexigotchi).

### C. DappRadar, Alchemy Dapp Store & PlayToEarn
- **Submit contracts for onchain DAU/volume tracking:**
  `Letters`, `Words`, `Rolls`, `Staking`, `Prestige`, `Jackpot`, `YieldDistributor`, `Bounty`, `Shop`, `Letterpress`, `SaleFees`.
- **Category tags:** Games, Word Game, Collectibles, Casual, Base.
- **Description (320 chars):**
  Lexigotchi is an onchain word-pet game on Base. Collect living letters, raise them from lowercase to UPPERCASE with rising pity odds, and lock five into a unique 1-of-1 word card from a 4,382-word dictionary. Wake your staked words each day to earn daily $WORD rewards and enter a provably fair daily jackpot draw.

### D. CoinGecko / Token Directory (`$WORD` Ecosystem Update)
- **Token contract:** `0x304e649e69979298bd1aee63e175adf07885fb4b` (Base)
- **Ecosystem utility update:**
  `$WORD` now powers two live Base mainnet word games sharing the same 4,382-word dictionary: **Let’s Have A Word!** (`letshaveaword.fun`) and **Lexigotchi** (`lexigotchi.fun`). In Lexigotchi, `$WORD` funds letter packs, commit-reveal rolls, word claims, card ascension, daily waking, peer-to-peer Seaport marketplace trades, daily jackpots, and weekly theme bounties.

---

## 4. Launch Community Drafts

### A. Product Hunt
- **Tagline (58 chars):** Collect living letters and own 1-of-1 words on Base
- **Description:**
  Lexigotchi turns a 4,382-word English dictionary into collectible, living word-pets. Tear open a sample pack right on the homepage (no wallet needed), try any 5-letter word on hand-drawn card faces, and when you’re ready to play, start with a free 5-letter pack plus 10 daily letters. Every word in the dictionary has only one owner. Keep your staked words awake each day to stay in the provably fair daily draw and weekly theme bounties.
- **Maker first comment:**
  Hey Product Hunt! I built Lexigotchi because I love daily word games and physical collectible card craft, and I wanted a game where owning a word actually feels like keeping a little desk companion alive. Every letter is a living character with animated eyes that track your cursor, every card face is hand-drawn vector art that renders live on your screen and as shareable cards, and the entire dictionary is finite: once someone spells CRANE or JAZZY, nobody else can claim it unless they trade for it. You can test any word and rip open a sample envelope right on lexigotchi.fun without connecting a wallet. Would love your feedback on the card feel and onboarding!
- **Gallery shot list (5 images):**
  1. Hero landing page with animated Stage word card + live dictionary stats.
  2. Interactive Demo Envelope tear on `/` showing five drawn living letters.
  3. Today stage with awake staked word card, daily wake streak, and pots.
  4. Collector profile tab showing 21 engraved Wordmarks, A–Z matrix, and 3-word Showcase.
  5. Share Card Studio + `/dictionary` explorer showing rarity tiers and live ownership.

### B. Show HN
- **Title:** Show HN: Lexigotchi – An onchain 4,382-word collectible dictionary game on Base
- **Body:**
  Hi HN, I built Lexigotchi (https://lexigotchi.fun), a daily word-pet and collectible dictionary game running on Base.

  A few technical choices that might be interesting here:
  - **Pre-committed daily draw without an oracle:** Every future daily secret word is locked into a reverse hash chain (`AnswerChain.sol`) before launch, so neither the team nor any player can steer future draws.
  - **Zero-burn commit-reveal upgrades:** Raising a lowercase letter to UPPERCASE uses blockhash commit-reveal (`Rolls.sol`) with rising pity odds (capping at 85%). A miss never destroys the letter.
  - **Deterministic engraved card art:** Every word card and 21 collector medallions render from shared SVG art both in React and in Satori OG image routes (`/s/<word>/card`, `/c/<handle>/card`) with concentric playing-card corner geometry.
  - **No wallet required to try it:** The homepage (`/`), `/dictionary`, and `/daily` archive ship zero wallet libraries and include an interactive sample pack tear and card builder using the real pack odds.
  - **Zero cookies:** Authentication uses signed bearer sessions in browser storage or Farcaster Quick Auth, and TelemetryDeck page counts never send wallet addresses, names, or words.

  Code is open source at https://github.com/starl3xx/lexigotchi. Happy to answer questions about the contract design, SVG pipeline, or game economy.

### C. Reddit Community Drafts (Tailored, Non-Spammy)
- **`r/wordgames` / `r/puzzles` (Play-first angle):**
  - *Title:* I built a daily 5-letter word-collecting game where every word in the 4,382-word dictionary can only have one owner
  - *Angle:* Lead with the interactive zero-wallet card builder and sample pack tear on `lexigotchi.fun`, plus the daily secret word archive at `lexigotchi.fun/daily`. Mention the optional onchain ownership gently at the end without hype.
- **`r/BaseChain` (Builder & ecosystem angle):**
  - *Title:* Lexigotchi is live on Base mainnet: gasless smart-wallet onboarding, 1-of-1 dictionary words, and a shared $WORD universe with Let’s Have A Word!
  - *Angle:* Highlight Base Paymaster gasless onboarding, Coinbase Onramp, Farcaster/Base App Mini App integration, open-source contracts, and the Clanker & Doodles Founding Partner collab sets coming next.
- **`r/indiegames` (Art & craft angle):**
  - *Title:* Showcasing our hand-drawn vector card faces and animated letter-pet characters in Lexigotchi (built with zero WebGL bloat)
  - *Angle:* Share a short clip/GIF of tearing open the sample envelope and flipping a Collector’s Case card, focusing on the engraved banknote card art and tactile CSS/SVG craft.

---

## 5. AEO (Answer Engine Optimization) & Indexing Verification Checklist

Run these checks after every production release to keep Google, ChatGPT, Perplexity, Claude, and RSS readers indexing cleanly:

1. **Robots & Sitemap:**
   - Verify `https://lexigotchi.fun/robots.txt` allows crawling of `/`, `/dictionary`, `/daily`, `/s/*`, `/c/*`, and `/docs/*` while keeping `/admin` and `/api/*` disallowed.
   - Verify `https://lexigotchi.fun/sitemap.xml` includes `/`, `/dictionary`, `/daily`, claimed `/s/<WORD>` pages, and active `/c/<account>` collector pages, and submit `https://lexigotchi.fun/sitemap.xml` in Google Search Console & Bing Webmaster Tools.
2. **LLM Discovery (`llms.txt`):**
   - Verify `https://lexigotchi.fun/llms.txt` lists plain-English game rules, `$WORD` universe context, and direct links to `/dictionary`, `/daily`, `/daily/feed.xml`, and `/docs`.
3. **Structured Data (JSON-LD):**
   - Test `/`, `/dictionary`, `/daily`, and a live `/s/<WORD>` page in Google’s Rich Results Test (`VideoGame`, `FAQPage`, `CollectionPage`, `ItemList`, `CreativeWork`).
4. **Syndication & Feeds:**
   - Verify `https://lexigotchi.fun/daily/feed.xml` validates as clean RSS 2.0 and never leaks held-back set words.
5. **Telegram Bot Discovery:**
   - Confirm `@lexigotchi_bot` inline mode is enabled in `@BotFather` (`/setinline`) so anyone in any Telegram chat can type `@lexigotchi_bot <word>` or `@lexigotchi_bot jackpot` and share live cards.
