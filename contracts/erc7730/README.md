# ERC-7730 clear-signing metadata

Plain-English wallet prompts for every player-facing transaction — "Purchase a 5-pack of
letters" instead of `commitPack(uint256)`. starl3xx’s call (2026-08-13): ship clear signing for
Base mainnet wallets.

Every `deployments[].address` is populated from the live Base mainnet registry
(`config/deployments.json`, chainId 8453).

## Submitting to Ledger’s registry

1. Validate: `pipx run erc7730 lint contracts/erc7730/` (fix any schema drift the linter flags).
2. PR the files into `github.com/LedgerHQ/clear-signing-erc7730-registry` under
   `registry/lexigotchi/`.

Coverage: Letters (packs, dailies, reveal), Words (claim, dissolve), Rolls, Staking
(stake/unstake/feed), Prestige, and the two MerkleEpochs claim surfaces. Operator-only
functions are deliberately absent — clear signing is for players.
