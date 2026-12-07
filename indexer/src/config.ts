const CONTRACT_ENV_ALIASES: ReadonlyArray<readonly string[]> = [
  ['INDEXER_CREDIT_REGISTRY_CONTRACT', 'CREDIT_REGISTRY_CONTRACT', 'CONTRACT_CREDIT_REGISTRY'],
  ['INDEXER_MARKETPLACE_CONTRACT', 'MARKETPLACE_CONTRACT', 'CONTRACT_MARKETPLACE'],
  ['INDEXER_RETIREMENT_TRACKER_CONTRACT', 'RETIREMENT_TRACKER_CONTRACT', 'CONTRACT_RETIREMENT_TRACKER'],
  ['INDEXER_VERIFIER_STAKE_CONTRACT', 'VERIFIER_STAKE_CONTRACT', 'CONTRACT_VERIFIER_STAKE'],
  ['INDEXER_MERKLE_BRIDGE_CONTRACT', 'MERKLE_BRIDGE_CONTRACT', 'CONTRACT_MERKLE_BRIDGE'],
  ['INDEXER_REVENUE_SPLIT_CONTRACT', 'REVENUE_SPLIT_CONTRACT', 'CONTRACT_REVENUE_SPLIT'],
];

/**
 * Contract addresses the indexer should watch. Supports INDEXER_*_CONTRACT,
 * *_CONTRACT, and CONTRACT_* env var naming conventions.
 */
export function contractIds(env: NodeJS.ProcessEnv = process.env): string[] {
  const ids = CONTRACT_ENV_ALIASES.map((aliases) =>
    aliases.map((k) => env[k]).find((v) => Boolean(v && v.trim())),
  )
    .filter((value): value is string => Boolean(value))
    .map((value) => value.trim())
    .filter(Boolean);

  if (ids.length === 0) {
    console.warn(
      '[Indexer] No contract addresses configured (INDEXER_*_CONTRACT / *_CONTRACT); will not receive events',
    );
  }

  return ids;
}
