import { PrismaClient, VerifierStatus } from '@prisma/client';

export interface VerifierUnregisteredEvent {
  verifier: string;
  returnedStake: number;
  txHash: string;
  timestamp: number;
}

/**
 * Indexer processor for `v_unreg` events emitted by the VerifierStake contract.
 */
export async function processVerifierUnregistered(
  prisma: PrismaClient,
  event: VerifierUnregisteredEvent,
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
      status: VerifierStatus.UNREGISTERED,
      stake: 0,
    },
  });
}
