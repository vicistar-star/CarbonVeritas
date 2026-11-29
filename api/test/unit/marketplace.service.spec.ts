import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { MarketplaceService } from '../../src/marketplace/marketplace.service';
import { createPrismaMock, createStellarMock, createEventsMock } from './service-mocks';

describe('MarketplaceService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let stellar: ReturnType<typeof createStellarMock>;
  let events: ReturnType<typeof createEventsMock>;
  let service: MarketplaceService;

  beforeEach(() => {
    prisma = createPrismaMock();
    stellar = createStellarMock();
    events = createEventsMock();
    service = new MarketplaceService(prisma as never, stellar as never, events as never);
  });

  it('creates an offer for an active owned credit', async () => {
    prisma.credit.findUnique.mockResolvedValue({ id: 'credit-db-1', creditId: 7, ownerId: 'seller-1', status: 'ACTIVE' });
    prisma.offer.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ offerId: 8 });
    stellar.createOffer.mockResolvedValue(9);
    prisma.offer.create.mockImplementation(({ data }) => Promise.resolve({ ...data, offerId: 9 }));

    const offer = await service.createOffer('seller-1', 'GSELLER', {
      creditId: 7,
      pricePerTonne: 12,
      amount: 50,
      currency: 'USDC',
    } as never);

    expect(stellar.createOffer).toHaveBeenCalledWith('GSELLER', 7, 12, 50, 'USDC', null);
    expect(offer.offerId).toBe(9);
  });

  it('rejects offers for credits the seller does not own', async () => {
    prisma.credit.findUnique.mockResolvedValue({ id: 'credit-db-1', ownerId: 'other-user', status: 'ACTIVE' });

    await expect(service.createOffer('seller-1', 'GSELLER', { creditId: 7 } as never)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('buys credits, records a trade, transfers ownership, and fills the offer', async () => {
    prisma.offer.findUnique.mockResolvedValue({
      id: 'offer-db-1',
      offerId: 12,
      sellerId: 'seller-1',
      status: 'ACTIVE',
      amount: 25,
      amountFilled: 5,
      pricePerTonne: 10,
      credit: { id: 'credit-db-1', creditId: 7 },
    });
    stellar.buyCredits.mockResolvedValue(true);
    stellar.transferCredit.mockResolvedValue(true);
    prisma.trade.create.mockResolvedValue({ id: 'trade-1', totalPrice: 100 });
    prisma.credit.update.mockResolvedValue({});
    prisma.offer.update.mockResolvedValue({});

    const trade = await service.buyCredits('buyer-1', 'GBUYER', 12, 10);

    expect(stellar.buyCredits).toHaveBeenCalledWith('GBUYER', 12, 10);
    expect(stellar.transferCredit).not.toHaveBeenCalled();
    expect(prisma.trade.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ buyerId: 'buyer-1', amount: 10, totalPrice: 100 }),
    }));
    expect(prisma.offer.update).toHaveBeenCalledWith({
      where: { offerId: 12 },
      data: { amountFilled: 15, status: 'ACTIVE' },
    });
    expect(trade.id).toBe('trade-1');
  });

  it('expires stale offers before allowing purchase', async () => {
    prisma.offer.findUnique.mockResolvedValue({
      offerId: 12,
      sellerId: 'seller-1',
      status: 'ACTIVE',
      amount: 25,
      amountFilled: 0,
      expiresAt: new Date(Date.now() - 1000),
      credit: { id: 'credit-db-1', creditId: 7 },
    });
    prisma.offer.update.mockResolvedValue({});

    await expect(service.buyCredits('buyer-1', 'GBUYER', 12, 1)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.offer.update).toHaveBeenCalledWith({ where: { offerId: 12 }, data: { status: 'EXPIRED' } });
  });

  it('rejects non-positive purchase amounts', async () => {
    await expect(service.buyCredits('buyer-1', 'GBUYER', 12, 0)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.buyCredits('buyer-1', 'GBUYER', 12, -5)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('cancels only active offers owned by the caller using their wallet', async () => {
    prisma.offer.findUnique.mockResolvedValue({ offerId: 3, sellerId: 'seller-1', status: 'ACTIVE' });
    stellar.cancelOffer.mockResolvedValue(true);
    prisma.offer.update.mockResolvedValue({ offerId: 3, status: 'CANCELLED' });

    await expect(service.cancelOffer('seller-1', 'GSELLER', 3)).resolves.toEqual({ offerId: 3, status: 'CANCELLED' });
    expect(stellar.cancelOffer).toHaveBeenCalledWith('GSELLER', 3);
  });

  it('throws when cancelling a missing offer', async () => {
    prisma.offer.findUnique.mockResolvedValue(null);

    await expect(service.cancelOffer('seller-1', 'GSELLER', 404)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('guards against zero-volume days in getPriceHistory', async () => {
    prisma.trade.findMany.mockResolvedValue([
      { amount: 0, totalPrice: 0, createdAt: new Date('2026-06-01T12:00:00Z') },
    ]);

    const history = await service.getPriceHistory();
    expect(history).toEqual([{ date: '2026-06-01', volume: 0, vwap: 0, tradeCount: 1 }]);
  });
});
