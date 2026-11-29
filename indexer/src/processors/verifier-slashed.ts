import { PrismaClient, VerifierStatus } from '@prisma/client';

export interface VerifierSlashedEvent {
  verifier: string;
  amount: number;
  txHash: string;
  timestamp: number;
}

/**
 * Indexer processor for `v_slash` events emitted by the VerifierStake contract.
 * Reduces stake and reputation by 10 (clamped at 0), and marks status SLASHED
 * when remaining stake reaches 0.
 */
export async function processVerifierSlashed(
  prisma: PrismaClient,
  event: VerifierSlashedEvent,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { stellarPub: event.verifier },
  });
  if (!user) return;

  const verifier = await prisma.verifier.findFirst({
    where: { userId: user.id },
  });
  if (!verifier) return;

  const newStake = Math.max(0, verifier.stake - event.amount);
  const newReputation = Math.max(0, verifier.reputation - 10);

  await prisma.verifier.update({
    where: { id: verifier.id },
    data: {
      stake: newStake,
      reputation: newReputation,
      status: newStake === 0 ? VerifierStatus.SLASHED : verifier.status,
    },
  });
}
