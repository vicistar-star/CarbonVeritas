import { PrismaClient } from '@prisma/client';

export interface VerifierStakedEvent {
  verifier: string;
  amount: number;
  txHash: string;
  timestamp: number;
}

/**
 * Indexer processor for `v_stake` events emitted by the VerifierStake contract.
 */
export async function processVerifierStaked(
  prisma: PrismaClient,
  event: VerifierStakedEvent,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { stellarPub: event.verifier },
  });
  if (!user) return;

  const verifier = await prisma.verifier.findFirst({
    where: { userId: user.id },
  });
  if (!verifier) return;

  await prisma.verifier.update({
    where: { id: verifier.id },
    data: {
      stake: verifier.stake + event.amount,
    },
  });
}
