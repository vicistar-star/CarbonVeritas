import { PrismaClient, CreditStatus } from '@prisma/client';

export interface CreditRejectedEvent {
  creditId: number;
  verifier: string;
  reason: string;
  timestamp: number;
  txHash: string;
}

export async function processCreditRejected(
  prisma: PrismaClient,
  event: CreditRejectedEvent,
): Promise<void> {
  const credit = await prisma.credit.findUnique({
    where: { creditId: event.creditId },
  });
  if (!credit) return;

  const verifier = await prisma.user.upsert({
    where: { stellarPub: event.verifier },
    update: {},
    create: { stellarPub: event.verifier },
  });

  const existing = await prisma.approval.findFirst?.({
    where: { creditId: credit.id, verifierId: verifier.id },
  });
  if (!existing) {
    await prisma.approval.create({
      data: {
        creditId: credit.id,
        verifierId: verifier.id,
        approved: false,
        comments: event.reason,
      },
    });
  }

  const threshold = Number(process.env.VERIFIER_THRESHOLD ?? '2');
  const quorum = Number(process.env.VERIFIER_QUORUM ?? '3');
  const rejectionCount =
    (await prisma.approval.count?.({
      where: { creditId: credit.id, approved: false },
    })) ?? 1;

  if (rejectionCount > Math.max(0, quorum - threshold)) {
    await prisma.credit.update({
      where: { creditId: event.creditId },
      data: { status: CreditStatus.REJECTED },
    });
  }
}
