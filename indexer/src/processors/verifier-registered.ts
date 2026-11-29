import { PrismaClient, VerifierStatus } from '@prisma/client';

export interface VerifierRegisteredEvent {
  verifier: string;
  amount: number;
  txHash: string;
  timestamp: number;
}

/**
 * Indexer processor for `v_reg` events emitted by the VerifierStake contract.
 * Upserts the User and ensures an ACTIVE Verifier record exists with initial
 * reputation 100 matching the on-chain contract.
 */
export async function processVerifierRegistered(
  prisma: PrismaClient,
  event: VerifierRegisteredEvent,
): Promise<void> {
  const user = await prisma.user.upsert({
    where: { stellarPub: event.verifier },
    update: {},
    create: { stellarPub: event.verifier },
  });

  const existing = await prisma.verifier.findFirst({
    where: { userId: user.id },
  });

  if (existing) {
    await prisma.verifier.update({
      where: { id: existing.id },
      data: {
        status: VerifierStatus.ACTIVE,
        stake: event.amount,
        reputation: 100,
        heartbeatAt: new Date(),
      },
    });
  } else {
    await prisma.verifier.create({
      data: {
        userId: user.id,
        status: VerifierStatus.ACTIVE,
        stake: event.amount,
        reputation: 100,
        heartbeatAt: new Date(),
      },
    });
  }
}
