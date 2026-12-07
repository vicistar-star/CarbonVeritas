import { PrismaClient } from '@prisma/client';

export interface CreditSubmittedEvent {
  creditId: number;
  issuer: string;
  projectId: string;
  methodology: string;
  vintageStart: string;
  vintageEnd: string;
  tonnes: number;
  geography: string;
  serialPrefix: string;
  sdgFlags: number;
  permanenceRating: number;
  bufferContributionPct: number;
  additionalityType: number;
  ipfsHash: string;
  timestamp: number;
  txHash: string;
}

function parseVintageDate(raw: string): Date {
  if (!raw) return new Date(0);
  const num = Number(raw);
  if (Number.isFinite(num) && num > 0) {
    return new Date(num < 1e12 ? num * 1000 : num);
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? new Date(0) : parsed;
}

export async function processCreditSubmitted(
  prisma: PrismaClient,
  event: CreditSubmittedEvent,
): Promise<void> {
  const issuer = await prisma.user.upsert({
    where: { stellarPub: event.issuer },
    update: {},
    create: { stellarPub: event.issuer },
  });

  const vintageStart = parseVintageDate(event.vintageStart);
  const vintageEnd = parseVintageDate(event.vintageEnd);

  await prisma.credit.upsert({
    where: { creditId: event.creditId },
    update: {
      projectId: event.projectId,
      methodology: event.methodology,
      vintageStart,
      vintageEnd,
      tonnes: event.tonnes,
      geography: event.geography,
      serialPrefix: event.serialPrefix,
      sdgFlags: event.sdgFlags,
      permanenceRating: event.permanenceRating,
      bufferContributionPct: event.bufferContributionPct,
      additionalityType: event.additionalityType,
      ipfsHash: event.ipfsHash,
      status: 'PENDING',
    },
    create: {
      creditId: event.creditId,
      projectId: event.projectId,
      methodology: event.methodology,
      vintageStart,
      vintageEnd,
      tonnes: event.tonnes,
      geography: event.geography,
      serialPrefix: event.serialPrefix,
      sdgFlags: event.sdgFlags,
      permanenceRating: event.permanenceRating,
      bufferContributionPct: event.bufferContributionPct,
      additionalityType: event.additionalityType,
      ipfsHash: event.ipfsHash,
      status: 'PENDING',
      issuerId: issuer.id,
      ownerId: issuer.id,
    },
  });
}
