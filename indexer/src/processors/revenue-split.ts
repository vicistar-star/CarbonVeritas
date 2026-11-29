export interface RevenueSplitConfiguredEvent {
  projectId: string;
  beneficiaryCount: number;
  txHash: string;
  ledgerSequence: number;
}

export interface RevenueSplitDistributedEvent {
  projectId: string;
  asset: string;
  amount: number;
  txHash: string;
  ledgerSequence: number;
}

/**
 * Structured confirmation logging for RevenueSplit contract events.
 */
export async function processRevenueSplitConfigured(
  event: RevenueSplitConfiguredEvent,
): Promise<void> {
  console.log(
    `[Indexer] Revenue split configured: projectId=${event.projectId}, beneficiaries=${event.beneficiaryCount}, ledger=${event.ledgerSequence}, tx=${event.txHash}`,
  );
}

export async function processRevenueSplitDistributed(
  event: RevenueSplitDistributedEvent,
): Promise<void> {
  console.log(
    `[Indexer] Revenue split distributed: projectId=${event.projectId}, asset=${event.asset}, amount=${event.amount}, ledger=${event.ledgerSequence}, tx=${event.txHash}`,
  );
}
