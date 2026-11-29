import { PrismaClient } from '@prisma/client';

export interface VerifierHeartbeatEvent {
  verifier: string;
  heartbeatAt: number;
  txHash: string;
  timestamp: number;
}

/**
 * Indexer processor for `v_hb` events emitted by the VerifierStake contract.
 */
export async function processVerifierHeartbeat(
  prisma: PrismaClient,
  event: VerifierHeartbeatEvent,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { stellarPub: event.verifier },
  });
  if (!user) return;

  const verifier = await prisma.verifier.findFirst({
    where: { userId: user.id },
  });
  if (!verifier) return;

  const ms = event.heartbeatAt > 1e12 ? event.heartbeatAt : event.heartbeatAt * 1000;
  await prisma.verifier.update({
    where: { id: verifier.id },
    data: {
      heartbeatAt: new Date(ms),
    },
  });
}
