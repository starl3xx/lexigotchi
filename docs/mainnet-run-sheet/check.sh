ok=0; bad=0; skip=0
same() { if [ "$(printf %s "$2" | tr '[:upper:]' '[:lower:]')" = "$(printf %s "$3" | tr '[:upper:]' '[:lower:]')" ]; then ok=$((ok+1)); echo "✓ $1"; else bad=$((bad+1)); echo "✗ $1: got $2, want $3"; fi; }
s() { local a="$1" f="$2"; shift 2; cast call "$a" "$f" "$@" --rpc-url "$RPC" 2>&1 | head -1; }
n() { s "$@" | awk '{print $1}'; }
t() { local a="$1" f="$2"; shift 2; cast call "$a" "$f" "$@" --rpc-url "$RPC" 2>&1 | awk '{print $1}' | paste -sd/ -; }
sum() { local o; o=$(cast call "$1" "$2" --rpc-url "$RPC" 2>&1 | head -1); case "$o" in \[*) printf %s "$o" | tr -d '[] ' | tr ',' '\n' | paste -sd+ - | bc ;; *) printf %s "$o" ;; esac; }
Z=0x0000000000000000000000000000000000000000
nope() { bad=$((bad+1)); echo "✗ $1"; }
isaddr() { printf %s "$1" | grep -qE '^0x[0-9a-fA-F]{40}$'; }
ECON=~/.paradev/projects/lexigotchi/contracts/config/economy.json
SUITE=("FeeRouter:$FEE_ROUTER_ADDR" "Letters:$LETTERS_ADDR" "Words:$WORDS_ADDR" "Rolls:$ROLLS_ADDR" "Staking:$STAKING_ADDR" "Prestige:$PRESTIGE_ADDR" "AnswerChain:$ANSWER_CHAIN_ADDR" "Jackpot:$JACKPOT_ADDR" "YieldDistributor:$YIELD_ADDR" "Bounty:$BOUNTY_ADDR")
[ "$(cast chain-id --rpc-url "$RPC")" = 8453 ] || echo "✗ The RPC is not Base mainnet (chain 8453): every line below reads the wrong chain."

echo "== Owners: the ten suite contracts are the Ledger's, none pending"
for x in "${SUITE[@]}"; do
  same "${x%%:*} owner" "$(s "${x#*:}" 'owner()(address)')" "$LEDGER"
  same "${x%%:*} pendingOwner" "$(s "${x#*:}" 'pendingOwner()(address)')" "$Z"
done

echo "== Roles"
same "FeeRouter treasury" "$(s "$FEE_ROUTER_ADDR" 'treasury()(address)')" "$LEDGER"
same "FeeRouter word is \$WORD" "$(s "$FEE_ROUTER_ADDR" 'word()(address)')" "$WORD_TOKEN_ADDR"
for x in "Letters:$LETTERS_ADDR" "Rolls:$ROLLS_ADDR" "Staking:$STAKING_ADDR" "Prestige:$PRESTIGE_ADDR"; do same "${x%%:*} signer" "$(s "${x#*:}" 'signer()(address)')" "$SIGNER_ADDR"; done
same "Words claimSigner" "$(s "$WORDS_ADDR" 'claimSigner()(address)')" "$SIGNER_ADDR"
for x in "Jackpot:$JACKPOT_ADDR" "YieldDistributor:$YIELD_ADDR" "Bounty:$BOUNTY_ADDR"; do same "${x%%:*} keeper" "$(s "${x#*:}" 'keeper()(address)')" "$KEEPER_ADDR"; done
same "AnswerChain keeper is the Jackpot" "$(s "$ANSWER_CHAIN_ADDR" 'keeper()(address)')" "$JACKPOT_ADDR"
for x in "Letters:$LETTERS_ADDR" "Rolls:$ROLLS_ADDR" "Words:$WORDS_ADDR" "Staking:$STAKING_ADDR" "Prestige:$PRESTIGE_ADDR"; do same "${x%%:*} priceKeeper" "$(s "${x#*:}" 'priceKeeper()(address)')" "$PRICE_KEEPER_ADDR"; done

echo "== The game"
same "Words dictionaryRoot is the reserve root" "$(s "$WORDS_ADDR" 'dictionaryRoot()(bytes32)')" "$ROOT"
same "AnswerChain currentCommit is the head" "$(s "$ANSWER_CHAIN_ADDR" 'currentCommit()(bytes32)')" "$V2_HEAD"
same "Letters caps sum (economy.json)" "$(sum "$LETTERS_ADDR" 'caps()(uint32[26])')" "$(jq '[.caps[]]|add' "$ECON")"
same "Letters forgeCaps sum (economy.json)" "$(sum "$LETTERS_ADDR" 'forgeCaps()(uint32[26])')" "$(jq '[.forgeCaps[]]|add' "$ECON")"
if isaddr "$LETTERPRESS_ADDR"; then
  same "Letters forger is the Letterpress" "$(s "$LETTERS_ADDR" 'forger()(address)')" "$LETTERPRESS_ADDR"
  same "FeeRouter isCollector(Letterpress)" "$(s "$FEE_ROUTER_ADDR" 'isCollector(address)(bool)' "$LETTERPRESS_ADDR")" true
  same "Letterpress owner" "$(s "$LETTERPRESS_ADDR" 'owner()(address)')" "$LEDGER"
  same "Letterpress pendingOwner" "$(s "$LETTERPRESS_ADDR" 'pendingOwner()(address)')" "$Z"
elif [ "$CHOICE_LETTERPRESS" = later ]; then
  same "Letters forger (none: Letterpress is for later)" "$(s "$LETTERS_ADDR" 'forger()(address)')" "$Z"
elif [ "$CHOICE_LETTERPRESS" = day ]; then
  nope "Letterpress was chosen for the day, but its address is not on the page: paste its deploy log, then run this again"
else
  nope "Letterpress at launch, or later: not decided yet. Decide it, then run this again"
fi
same "Letters upgradersLocked" "$(s "$LETTERS_ADDR" 'upgradersLocked()(bool)')" true
same "Letters isUpgrader(Rolls)" "$(s "$LETTERS_ADDR" 'isUpgrader(address)(bool)' "$ROLLS_ADDR")" true
same "Letters isUpgrader(Words)" "$(s "$LETTERS_ADDR" 'isUpgrader(address)(bool)' "$WORDS_ADDR")" true
same "Words rolls is Rolls" "$(s "$WORDS_ADDR" 'rolls()(address)')" "$ROLLS_ADDR"
same "Words prestige is Prestige" "$(s "$WORDS_ADDR" 'prestige()(address)')" "$PRESTIGE_ADDR"
same "Rolls staking is Staking" "$(s "$ROLLS_ADDR" 'staking()(address)')" "$STAKING_ADDR"
same "Words raisersLocked (false until the owner locks it)" "$(s "$WORDS_ADDR" 'raisersLocked()(bool)')" false
same "Rolls stakingLocked (false until the owner locks it)" "$(s "$ROLLS_ADDR" 'stakingLocked()(bool)')" false
same "Words tierMultiplierBps(0…4)" "$(for i in 0 1 2 3 4; do n "$WORDS_ADDR" 'tierMultiplierBps(uint256)(uint32)' $i; done | paste -sd/ -)" 10000/20000/30000/50000/80000
same "Words claimFee(4) is 8 × claimPrice" "$(n "$WORDS_ADDR" 'claimFee(uint8)(uint256)' 4)" "$(echo "$(n "$WORDS_ADDR" 'claimPrice()(uint256)') * 8" | bc)"
same "FeeRouter splits(7) SHOP" "$(t "$FEE_ROUTER_ADDR" 'splits(uint8)(uint16,uint16,uint16,uint16)' 7)" 10000/0/0/0
same "FeeRouter splits(8) FORGE" "$(t "$FEE_ROUTER_ADDR" 'splits(uint8)(uint16,uint16,uint16,uint16)' 8)" 7500/1000/1000/500
same "FeeRouter bountyCarveBps" "$(n "$FEE_ROUTER_ADDR" 'bountyCarveBps()(uint16)')" 1500
same "FeeRouter poolPayer is YieldDistributor" "$(s "$FEE_ROUTER_ADDR" 'poolPayer()(address)')" "$YIELD_ADDR"
same "FeeRouter jackpotPayer is Jackpot" "$(s "$FEE_ROUTER_ADDR" 'jackpotPayer()(address)')" "$JACKPOT_ADDR"
same "FeeRouter bountyPayer is Bounty" "$(s "$FEE_ROUTER_ADDR" 'bountyPayer()(address)')" "$BOUNTY_ADDR"
same "FeeRouter isCollector(SaleFees)" "$(s "$FEE_ROUTER_ADDR" 'isCollector(address)(bool)' "$SALE_FEES_ADDR")" true
same "FeeRouter poolBalance is the seed (step 0.4)" "$(n "$FEE_ROUTER_ADDR" 'poolBalance()(uint256)')" "$POOL_SEED_WEI"
same "YieldDistributor DAILY_CAP_BPS" "$(n "$YIELD_ADDR" 'DAILY_CAP_BPS()(uint16)')" 100
same "Bounty PERIOD_DAYS" "$(n "$BOUNTY_ADDR" 'PERIOD_DAYS()(uint256)')" 7

echo "== Launch prices (as deployed, until the first price keeper run)"
same "Letters packPrice" "$(n "$LETTERS_ADDR" 'packPrice()(uint256)')" "$PACK_PRICE"
same "Rolls rollPrice" "$(n "$ROLLS_ADDR" 'rollPrice()(uint256)')" "$ROLL_PRICE"
same "Words claimPrice" "$(n "$WORDS_ADDR" 'claimPrice()(uint256)')" "$CLAIM_PRICE"
same "Staking snackPrice" "$(n "$STAKING_ADDR" 'snackPrice()(uint256)')" "$SNACK_PRICE"
same "Prestige prestigeFee" "$(n "$PRESTIGE_ADDR" 'prestigeFee()(uint256)')" "$PRESTIGE_FEE"

echo "== Names and metadata"
same "Words name" "$(s "$WORDS_ADDR" 'name()(string)')" '"Lexigotchi Words"'
same "Words symbol" "$(s "$WORDS_ADDR" 'symbol()(string)')" '"LEXIWORD"'
same "Letters name" "$(s "$LETTERS_ADDR" 'name()(string)')" '"Lexigotchi Letters"'
same "Letters symbol" "$(s "$LETTERS_ADDR" 'symbol()(string)')" '"LEXILETTER"'
same "Letters uri(0)" "$(s "$LETTERS_ADDR" 'uri(uint256)(string)' 0)" '"https://lexigotchi.fun/api/letter/{id}"'
same "Words contractURI" "$(s "$WORDS_ADDR" 'contractURI()(string)')" '"https://lexigotchi.fun/api/collection/words"'
same "Letters contractURI" "$(s "$LETTERS_ADDR" 'contractURI()(string)')" '"https://lexigotchi.fun/api/collection/letters"'

echo "== Shop and Cosmetics"
if isaddr "$SHOP_ADDR" && isaddr "$COSMETICS_ADDR"; then
  for x in "Shop:$SHOP_ADDR" "Cosmetics:$COSMETICS_ADDR"; do
    same "${x%%:*} owner" "$(s "${x#*:}" 'owner()(address)')" "$LEDGER"
    same "${x%%:*} pendingOwner" "$(s "${x#*:}" 'pendingOwner()(address)')" "$Z"
  done
  same "Shop usdc is Circle's USDC" "$(s "$SHOP_ADDR" 'usdc()(address)')" "$USDC_ADDR"
  same "Shop revenueWallet" "$(s "$SHOP_ADDR" 'revenueWallet()(address)')" "$REVENUE_ADDR"
  same "Shop cosmetics" "$(s "$SHOP_ADDR" 'cosmetics()(address)')" "$COSMETICS_ADDR"
  same "Shop itemCount (it deploys empty)" "$(n "$SHOP_ADDR" 'itemCount()(uint256)')" 0
  same "FeeRouter isCollector(Shop)" "$(s "$FEE_ROUTER_ADDR" 'isCollector(address)(bool)' "$SHOP_ADDR")" true
  same "Cosmetics isMinter(Shop)" "$(s "$COSMETICS_ADDR" 'isMinter(address)(bool)' "$SHOP_ADDR")" true
  same "Cosmetics royalty (receiver/bps of 10000)" "$(t "$COSMETICS_ADDR" 'royaltyInfo(uint256,uint256)(address,uint256)' 1 10000)" "$REVENUE_ADDR/250"
  same "Cosmetics name" "$(s "$COSMETICS_ADDR" 'name()(string)')" '"Lexigotchi Cosmetics"'
  same "Cosmetics contractURI" "$(s "$COSMETICS_ADDR" 'contractURI()(string)')" '"https://lexigotchi.fun/api/collection/cosmetics"'
elif isaddr "$SHOP_ADDR" || isaddr "$COSMETICS_ADDR"; then
  nope "Only one of the Shop's and Cosmetics' addresses is on the page: paste the Shop's whole deploy log, then run this again"
elif [ "$CHOICE_SHOP" = later ]; then
  skip=$((skip+1)); echo "– skipped: the Shop is for later"
elif [ "$CHOICE_SHOP" = day ]; then
  nope "The Shop was chosen for the day, but its addresses are not on the page: paste its deploy log, then run this again"
else
  nope "The Shop on the day, or later: not decided yet. Decide it, then run this again"
fi
echo "$ok passed, $bad failed, $skip skipped"
