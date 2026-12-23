# Lexigotchi Messaging Guide

## Positioning
Lexigotchi is a word-pet game: collect living letters, raise them, and spell words nobody else can own.

That makes "word pets" the category, and Lexigotchi the first game in it. The line covers the three things no other game puts together:
- Pets: care, moods, a reason to come back every day. "Your letters nod off. Wake your words."
- Collecting and raising: rarity, chasing the rare one, a glow-up you earn. "Every letter starts lowercase. The rare ones are really rare."
- Words: a finite dictionary everyone already knows. "4,060 words at launch. One owner each." Themed sets add new words over time (decisions.md #97). Where the full dictionary matters: "a 4,382-word dictionary, with 322 words held back for themed sets and partner collabs". Never quote the 4,584-word answer pool as the dictionary's size.
- A held-back word: "X joins the game in an upcoming themed set." Never "not a word", never which set or when (`lib/sets/copy.ts`).

Being onchain is the fourth ingredient, but it's proof, not the pitch. It's why "yours" means yours: you can sell a word, sell a letter, or keep the whole set, and nobody can take it back. Lead with the pet and the word, and let ownership answer "so what?"

Tagline (unchanged): Raise your letters. Spell your words. Own the dictionary.

## The premise that never changes
Every piece of marketing, whatever its hook, has to be true to this loop and never contradict it.
1. Collect letters. Free to start: a pack of 5, plus 10 free daily letters, for linking Farcaster, X or a Coinbase-verified wallet.
2. Raise them. Roll a letter from lowercase to UPPERCASE. A miss never hurts it.
3. Spell words. Five letters make a word from the dictionary, and that word is yours alone.
4. Wake them every day. Stake your words and wake them every day. An awake word is in the running for the daily jackpot, and an all-UPPERCASE one earns $WORD every day.
One sentence: Collect letters, raise them, spell words only you can own, and wake them every day.

## Hooks
One hook per post or page section, and always land on the premise.
| Hook | Lead line | Best for | Where |
| Own a word | There's only one CRANE. It could be yours. | Collectors, crypto natives | X, landing hero, Market |
| Pets made of letters | Your letters nod off. | Casual players, '90s kids | X, Base App, onboarding |
| The rare ones | Only 138 q's will ever exist. | Collectors, completionists | X, countdown posts |
| The glow-up | Every letter starts lowercase. | Gamers | Roll and ascension moments |
| The daily word | One word wins every day. Is yours staked and awake? | LHAW players, word-game fans | Farcaster, daily posts |
| Word nerd | The cheapest word in the game is ASSES. We don't make the rules. | Everyone, for shares | X replies, launch thread |
| Make it yours | Give your words a home. | Players who already have a word | Shop drops, card faces |
| Made by one person | One builder, two word games, a $WORD universe. | Farcaster, Base builders | Jake's own posts |
Rules: lead with a pet, a word or a rare letter, never with earning. Facts beat adjectives. The jackpot always carries "staked and awake".

## Voice and words
Warm and mischievous, with a bit of vaudeville. A game about the alphabet that takes its silliness seriously; the dictionary supplies half the jokes. Short sentences. Letters are characters, written in their case ("your q is asleep"). House greeting: HEYOO.
The Tamagotchi/Pokémon comparison stays internal: both are guarded trademarks, so never name them in player-facing copy, and avoid near-quotes ("gotta spell 'em all") and "Pokédex".
| Say | Instead of |
| letters, words | NFTs, tokens, assets |
| yours, one owner, onchain | Web3, decentralized |
| raise, roll | gamble, bet, upgrade |
| spell, claim (a word) | mint (a word) |
| wake, awake, sleepy, asleep | feed, fed, snack, peckish, hungry (the old words: decisions.md #63); maintain, upkeep; "keep them awake" (it reads as the opposite of care) |
| the daily word, the jackpot | lottery, draw, ticket |
| earns $WORD every day | yield, APR, returns, passive income |
| Dictionary | Lexidex |
| the Market | marketplace, exchange |
| the front (the side of a card with the word on it) | the scene, the face (for the side) |
| the face, a card face (the picture on the front, behind the word) | scene, background, skin |
| the back (the side with the word's story) | the reverse |
Never write: price, pump, moon, invest, investment, "number go up", or any dollar figure for $WORD or for the jackpot. Prices of game actions in USD ("a pack is $1") are fine. One exception (owner, 2026-11-26, decisions.md #46): Today's three pot tiles (the jackpot, the bounty, the Rewards Pool) show "about $X" beside each $WORD amount, and never for test $WORD. A second exception (owner, 2026-11-26, decisions.md #38 as amended): the earnings share PICTURE says "about $X" under what the player's words have earned, from a figure the server signed at a live price, and never for test $WORD. Share text (the post's own words), reminders, the landing page, the docs, and bot posts keep the rule. Inside the game, beside a $WORD amount (owner, 2026-11-29, decisions.md #80): "≈$1.00", in the test game too, always read "at current $WORD price" on the same screen, and never without a live price. It says what an amount is at that price, never that test $WORD has a value, and the amount still says "test $WORD". It changes the pot tiles' "never for test $WORD" (the test game says "≈$X" there), and the jackpot and the bounty show it on their own pages too (owner, 2026-11-29); the earnings picture and everything outside the game keep their rule.

The claim fee follows the word's rarity (owner, 2026-11-27, decisions.md #60): Common $0.50, Uncommon $1, Rare $1.50, Legendary $2.50, Mythic $4. Write "$0.50" only where it is plainly a Common word's fee ("Your first Common is still $0.50"); anywhere else say "from $0.50", and say why a price is what it is by its tier ("Rare word: $1.50 to claim"). Where prices are listed (the docs, the cheat sheet), give the ladder as a table or one line per tier.

## Landing page
| Section | Proposed |
| Eyebrow | A word-pet game on Base (the only eyebrow anywhere: decisions.md #113) |
| Headline | Raise your letters. Spell your words. Own the dictionary. (keep) |
| Subhead | Collect little letter characters, raise them to UPPERCASE, and spell five-letter words nobody else can own. Wake them every day, and every word you hold is in the running when the day's word is drawn. |
| Main button | Get your free letters |
| Fact strip | 4,060 words, one owner each · 22 of 44 Mythic words left to claim (both live; "words at launch" when they can't be read) · 138 q's, ever · 15 free letters to start |
| How it works | From one letter to a word that's yours. (keep the four steps) |
| Ownership | Every word has one owner. Your letters and words live in your wallet, not on our server. Sell a word on the Market, buy the one letter you're missing, or keep the whole set. |
| Care | They nod off. An awake word bounces. Miss a day and it's sleepy; miss three and it's asleep, and it sits out the jackpot until you wake it. With a linked account, the first word you wake each day is free. |
| The ladder | Every letter starts lowercase. Raise it to UPPERCASE, then take a finished word up the ladder: Gilded 1 through 4, then Holographic. A miss never hurts it. |
| Jackpot and bounty | Each day one word is drawn. If you hold it, staked and awake, the pot is yours. |
| $WORD universe | Same dictionary as Let's Have A Word! The words you guess there, you can own here. |
| Closing | Your letters are waiting. (keep) |
Page title and share description: "Lexigotchi: a word-pet game on Base. Collect letters, raise them, and spell words only you can own."

## Docs and in-game
- Docs welcome: "Lexigotchi is a word-pet game on Base. Collect living letters, raise them, and spell words nobody else can own." Then the four steps.
- Reminders: the pet voice, naming the letter or word: "your q is asleep", "GOOFY is sleepy", "your free letter is here".
- A pack comes **by mail** (decisions.md #49; the owner: "We should use 'Mail' instead of Post"): an envelope, a stamp, a postmark with its number, torn open by the player. Say mail, envelope, tear, "is waiting"; never post, parcel, delivery, or shipping. The envelope says "For @handle" (else "For you"), "from the Lexigotchi Mint", and "Contents: 5 letters". Its status line says only what is true at that moment ("Paid. It's in the mail.", "No. 4,512 is yours. Minting your letters…", "They're here. Tear along the top."). Letters from the Market never come by mail.
- Empty states: an empty bag says "No letters yet. Your free pack is waiting." An empty word list says "No words yet. Five letters make one."
- Card backs keep "1 of 1" and "One of 50 Mythic words".
- Bot posts write like the game, not like a changelog: short, using the letter's case.
- A player's closest word to the day's (owner, 2026-12-05, decisions.md #126) is word play, never a near win: "Your CRANK shares 4 letters with it, each in the same place." Say which letters are shared; never "so close", "almost", "nearly", or "one letter away", and nothing about the pot in the same line. It is the player's alone: never in a post, the bot, or anywhere public. On a day whose word is held back in a set, say nothing about it at all.
- The owner's care line, when they hold the day's word and it is asleep: "Yours is asleep now, and an asleep word sits out the jackpot. Wake your words every day to keep them in the running." It says what is true now, never why the word sat out at the reveal (its sleep clock runs while it's unstaked and goes with it when it's sold). Asleep, never hungry. "Your words", not "it": a revealed word is never drawn again. Only the owner reads it, and the advice only where this wallet can wake the word (its owner or its caretaker). An unstaked word gets no "why": the player may have spelled or bought it after the reveal.
- When $WORD moves (owner, 2026-11-29, decisions.md #85, his choice A), the bot's post gives the move as a percent over the time it took ("$WORD is up 12% in the last 3 days") and what it did to a pack's cost in the game, in (test) $WORD. Never a dollar figure for $WORD there, and never the word "price". A big buy says what was bought and what was paid ("Someone just bought 115.01M $WORD for 0.018 ETH"), names nobody, and gives no dollar figure either.
- A Market sale (owner, 2026-12-17, decisions.md #137) says what sold and what was paid, in $WORD (or test $WORD on testnet), with a word's rarity: "Someone just bought CRANE, a Common word, for 10.00M $WORD." "Someone just bought 4 × Q for 8.00M $WORD." It names nobody and gives no dollar figure; the dollars are only the console's floor for which sales are posted.

## Social (reference; the daily word and a Mythic word are built: decisions.md #127)
The X account posts two of these by itself (owner, 2026-12-05): the daily word and a Mythic word, in `lib/xPosts`'s words, which name nobody ("A player held it", "OXBOW has an owner"), and on a test network say "test $WORD" and that it's the beta. The daily word's picture is its card beside a tag ("Today’s word", the day, "Rolled over to" or "A player won", and the amount; `lib/revealPicture`, decisions.md #130). When it can, the daily word carries the share video instead (the card turning over, its back naming no player; decisions.md #132), and the picture when it can’t. Both keep their native picture or video on Tweet 1 and attach a self-reply (`shareCardReply`) with the word’s clickable share card link (or `/play` on a held-back day); the two are scheduled together, 90 seconds ahead, because X’s rules refuse a link in a post sent at once. The rest still wait for the owner's go-ahead.
Letter reveal: "Meet q. Rarest letter in the game. Only 138 will ever exist. Most players will never hold one."
Daily word: "Today's word: CRANE. Held by @name, staked and awake. The pot is theirs." / "Today's word: GLOAT. Nobody had it staked and awake, so the pot rolls over."
A Mythic is claimed: "FUZZY has an owner. 1 of 44 Mythic words in the game. 43 still out there." (Count the words on offer, never the dictionary's 50: a word held back for a set isn't out there yet. decisions.md #111.)
Word nerd: "The cheapest word to spell in Lexigotchi is EASES. We didn't write the dictionary. We just respect it."
The pet: "somewhere, a lowercase y is nodding off. wake your words."
Glow-up: "lowercase → UPPERCASE → Gilded → Holographic. First Holographic word in the game: PUFFY, raised by @name."
Weekly bounty: "This week's bounty: words that end in Y. Hold one, staked and awake, and you share the pool. Rarer words take a bigger share."
Launch: "Lexigotchi is live on Base. Collect little letter characters, raise them, and spell words nobody else can own. There's only one of each. Your first 15 letters are free."
starl3xx's builder posts stay in starl3xx's own voice.

---

_Notes kept outside the guide (the guide above is verbatim, decisions.md #24):_

- **The Collection rename has landed** (Parts 5 & 6): player-facing UI, landing/collab pages, docs (`docs-site/`), emails, and NFT metadata call the player's inventory **Collection** (`your collection`, `Collection`) rather than Bag. Internal code identifiers (`view: "bag"`, `BagScreen`, `unionBag`) stay unchanged for stability.
- **The tier rename has landed** (decisions.md #23, PR #203; fixed counts in #105): the 50 rarest words are Mythic (44 open at launch), and the old Epic tier is now Legendary (200 total). The app and the landing page render the top
  tier's name from the code (`TIERS` in `src/lib/economy.ts`), so a future rename follows on its own;
  the docs site types the names.
- **Every number in app copy is derived, never typed** (`src/lib/howItWorks.ts`): the word count,
  the top-tier count, the rarest letter's supply (138 q's at the 3.0× supply, on Sepolia too since
  its reset of 2026-12-02), and the free letters to start (the free pack plus
  `freeDailyLimit`).
- **The guard:** `tests/copy-rules.test.ts` fails on the never-write list and the "Instead of" terms
  in player-facing code and the player docs (contracts.mdx and fairness.mdx keep their technical
  terms). An exception needs an entry with a reason.
