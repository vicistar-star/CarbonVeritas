import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { CarbonVeritasClient } from '../src/client';
import { AdminModule } from '../src/admin';
import { WebhooksModule } from '../src/webhooks';
import { ReportingModule } from '../src/reporting';
import { BridgeModule } from '../src/bridge';
import { RevenueSplitModule } from '../src/revenue-split';
import { VerifiersModule } from '../src/verifiers';

interface RecordedRequest {
  method?: string;
  url?: string;
  data?: unknown;
  params?: Record<string, unknown>;
  headers?: Record<string, string>;
}

function makeHarness() {
  const requests: RecordedRequest[] = [];

  const adapter = async (
    config: InternalAxiosRequestConfig,
  ): Promise<AxiosResponse> => {
    requests.push({
      method: config.method,
      url: config.url,
      data: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
      params: config.params as Record<string, unknown>,
      headers: config.headers as Record<string, string>,
    });

    let data: unknown;
    const url = config.url ?? '';
    const method = config.method;
    if (url.endsWith('/auth/token')) {
      data = { accessToken: 'jwt-test-token', refreshToken: 'refresh-token' };
    } else if (url.endsWith('/auth/challenge')) {
      data = { challengeId: 'challenge-1', transaction: 'AAAAAA==' };
    } else if (url.endsWith('/admin/config') && method === 'patch') {
      data = true;
    } else if (url.endsWith('/admin/verifiers/remove')) {
      data = true;
    } else if (url.endsWith('/admin/verifiers')) {
      data = [{ address: 'GADMIN' }];
    } else if (url.endsWith('/admin/system')) {
      data = {
        network: { connected: true, sequence: 1234 },
        counts: { users: 1, credits: 2, verifiers: 1, offers: 0, retirements: 0, webhooks: 2 },
      };
    } else if (url.endsWith('/webhooks/deliveries')) {
      data = [
        {
          id: 'delivery-1',
          webhookId: 'wh-1',
          eventType: 'credit.approved',
          payload: {},
          success: true,
          attempts: 1,
          statusCode: 200,
          durationMs: 42,
          error: null,
          createdAt: '2026-08-01T00:00:00.000Z',
        },
      ];
    } else if (url.includes('/webhooks/')) {
      data = { ok: true };
    } else if (url.endsWith('/webhooks') && method === 'post') {
      data = {
        id: 'wh-1',
        url: 'https://example.com/hook',
        events: ['credit.approved', 'credit.minted'],
        active: true,
        createdAt: '2026-08-01T00:00:00.000Z',
      };
    } else if (url.endsWith('/webhooks')) {
      data = [
        {
          id: 'wh-1',
          url: 'https://example.com/hook',
          events: ['credit.approved'],
          active: true,
          createdAt: '2026-08-01T00:00:00.000Z',
        },
      ];
    } else if (url.endsWith('/reporting/scope3')) {
      data = {
        reportType: 'scope3',
        reportingPeriod: 'all-time',
        generatedAt: '2026-08-01T00:00:00.000Z',
        account: { wallet: 'GWALLET' },
        summary: {
          totalTonnesRetired: 150,
          totalRetirements: 2,
          totalCredits: 2,
          byMethodology: [
            { methodology: 'VCS:VM0007', tonnes: 100, retirements: 1 },
          ],
          byGeography: [],
          byVintage: [],
        },
        lineItems: [
          {
            retirementId: 'r-1',
            creditId: 7,
            projectId: 'P-001',
            methodology: 'VCS:VM0007',
            geography: 'BR',
            vintageStart: '2024-01-01',
            vintageEnd: '2024-12-31',
            serialPrefix: 'VCS-',
            tonnesRetired: 100,
            beneficiary: 'NetZero Corp',
            reason: 'Offset',
            accountingPeriod: '2026-Q1',
            retirementDate: '2026-06-01T00:00:00.000Z',
            txHash: '0xtx1',
            ledgerSequence: 42,
            certificateHash: 'cert-1',
          },
        ],
      };
    } else if (url.endsWith('/bridge/in')) {
      data = {
        id: 'bridge-1',
        creditId: 7,
        sourceRegistry: 'VERRA',
        sourceSerial: 'VCS-1500-00034567-2023',
        merkleRoot: '5c3d' + '0'.repeat(60),
        status: 'INBOUND',
        txHash: 'tx-bridge-in',
        timestamp: '2026-08-01T00:00:00.000Z',
        bridger: { id: 'u-1', stellarPub: 'GWALLET' },
      };
    } else if (url.match(/\/bridge\/credits\/\d+\/out$/)) {
      data = {
        id: 'bridge-1',
        creditId: 7,
        sourceRegistry: 'VERRA',
        sourceSerial: 'VCS-1500-00034567-2023',
        merkleRoot: '5c3d' + '0'.repeat(60),
        status: 'OUTBOUND',
        txHash: 'tx-bridge-out',
        timestamp: '2026-08-01T00:00:00.000Z',
        bridger: { id: 'u-1', stellarPub: 'GWALLET' },
      };
    } else if (url.endsWith('/bridge/records')) {
      data = {
        data: [
          {
            id: 'bridge-1',
            creditId: 7,
            sourceRegistry: 'VERRA',
            sourceSerial: 'VCS-1500-00034567-2023',
            merkleRoot: '5c3d' + '0'.repeat(60),
            status: 'INBOUND',
            txHash: 'tx-bridge-in',
            timestamp: '2026-08-01T00:00:00.000Z',
            bridger: { id: 'u-1', stellarPub: 'GWALLET' },
          },
        ],
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      };
    } else if (url.endsWith('/bridge/registries/VERRA/root') && method === 'post') {
      data = {
        registry: 'VERRA',
        blockHeight: 24150000,
        txHash: 'tx-root-update',
      };
    } else if (url.match(/\/bridge\/registries\/[^/]+\/root$/)) {
      data = {
        registry: 'VERRA',
        root: '5c3d' + '0'.repeat(60),
        blockHeight: 24150000,
        updatedAt: 1785600000,
      };
    } else if (url.endsWith('/revenue-split/P-001/config') && method === 'post') {
      data = { projectId: 'P-001', txHash: 'tx-configure' };
    } else if (url.match(/\/revenue-split\/[^/]+\/config$/)) {
      data = {
        projectId: 'P-001',
        beneficiaries: [
          { address: 'GBENEFICIARY1', bps: 6000 },
          { address: 'GBENEFICIARY2', bps: 4000 },
        ],
        protocolFeeBps: 50,
      };
    } else if (url.endsWith('/revenue-split/P-001/distribute')) {
      data = {
        projectId: 'P-001',
        asset: 'GUSDC',
        amount: 1000000000,
        txHash: 'tx-distribute',
      };
    } else if (url.endsWith('/verifiers/register')) {
      data = {
        id: 'v-1',
        userId: 'u-1',
        status: 'ACTIVE',
        stake: 50000,
        reputation: 100,
        createdAt: '2026-08-01T00:00:00.000Z',
        user: { stellarPub: 'GVERIFIER' },
      };
    } else if (url.endsWith('/verifiers/pending')) {
      data = [
        {
          id: 1,
          creditId: 101,
          projectId: 'P-001',
          methodology: 'VM0007',
          status: 'PENDING',
        },
      ];
    } else if (url.endsWith('/approvals')) {
      data = [
        {
          id: 'appr-1',
          verifierId: 'v-1',
          creditId: 101,
          decision: 'APPROVED',
          createdAt: '2026-08-01T00:00:00.000Z',
        },
      ];
    } else if (url.endsWith('/heartbeat')) {
      data = {
        id: 'v-1',
        status: 'ACTIVE',
        heartbeatAt: '2026-08-01T00:00:00.000Z',
      };
    } else if (url.match(/\/verifiers\/[^/]+$/)) {
      data = {
        id: 'v-1',
        userId: 'u-1',
        status: 'ACTIVE',
        stake: 50000,
        reputation: 100,
        totalApprovals: 5,
        user: { stellarPub: 'GVERIFIER' },
      };
    } else if (url.endsWith('/verifiers')) {
      data = [
        {
          id: 'v-1',
          userId: 'u-1',
          status: 'ACTIVE',
          stake: 50000,
          reputation: 100,
          user: { stellarPub: 'GVERIFIER' },
        },
      ];
    } else {
      data = {};
    }

    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };

  const client = new CarbonVeritasClient({ apiUrl: 'http://api.test', adapter });
  return { client, requests };
}

describe('CarbonVeritasClient', () => {
  it('requests a SEP-10 challenge for a wallet address', async () => {
    const { client, requests } = makeHarness();
    const challenge = await client.requestChallenge('GABCDE');

    expect(challenge).toEqual({ challengeId: 'challenge-1', transaction: 'AAAAAA==' });
    expect(requests).toHaveLength(1);
    expect(requests[0].method).toBe('post');
    expect(requests[0].url).toBe('/auth/challenge');
    expect(requests[0].data).toEqual({ wallet: 'GABCDE' });
  });

  it('stores the bearer token after authentication', async () => {
    const { client, requests } = makeHarness();
    const session = await client.authenticate('GABCDE', 'SIGNED_XDR', 'challenge-1');

    expect(session.accessToken).toBe('jwt-test-token');
    expect(client.authToken).toBe('jwt-test-token');

    await client.health();
    const healthReq = requests.find((r) => r.url === '/health');
    expect(healthReq?.headers?.['Authorization']).toBe('Bearer jwt-test-token');
  });

  it('reports the configured api url and network', () => {
    const { client } = makeHarness();
    expect(client.apiUrl).toBe('http://api.test');
    expect(client.network).toBe('testnet');
  });
});

describe('AdminModule', () => {
  it('reads protocol config from /admin/config', async () => {
    const { client, requests } = makeHarness();
    const admin = new AdminModule(client);
    await admin.getProtocolConfig();

    expect(requests[0].method).toBe('get');
    expect(requests[0].url).toBe('/admin/config');
  });

  it('updates protocol config with a PATCH body', async () => {
    const { client, requests } = makeHarness();
    const admin = new AdminModule(client);
    const result = await admin.updateProtocolConfig({
      verifierThreshold: 3,
      verifierQuorum: 3,
      approvalWindow: 2592000,
      protocolFeeBps: 100,
      bufferPoolPct: 10,
    });

    expect(result).toBe(true);
    expect(requests[0].method).toBe('patch');
    expect(requests[0].url).toBe('/admin/config');
    expect(requests[0].data).toEqual({
      verifierThreshold: 3,
      verifierQuorum: 3,
      approvalWindow: 2592000,
      protocolFeeBps: 100,
      bufferPoolPct: 10,
    });
  });

  it('lists contract addresses and verifiers', async () => {
    const { client, requests } = makeHarness();
    const admin = new AdminModule(client);

    await admin.getContracts();
    const verifiers = await admin.listVerifiers();

    expect(requests[0].url).toBe('/admin/contracts');
    expect(requests[1].url).toBe('/admin/verifiers');
    expect(verifiers).toEqual([{ address: 'GADMIN' }]);
  });

  it('adds and removes verifiers via admin endpoints', async () => {
    const { client, requests } = makeHarness();
    const admin = new AdminModule(client);

    await admin.addVerifier('GVERIFIER');
    await admin.removeVerifier('GVERIFIER');

    expect(requests[0]).toMatchObject({ method: 'post', url: '/admin/verifiers', data: { address: 'GVERIFIER' } });
    expect(requests[1]).toMatchObject({ method: 'post', url: '/admin/verifiers/remove', data: { address: 'GVERIFIER' } });
  });

  it('reports system status with network and counts', async () => {
    const { client, requests } = makeHarness();
    const admin = new AdminModule(client);

    const status = await admin.getSystemStatus();

    expect(requests[0].url).toBe('/admin/system');
    expect(status.network.connected).toBe(true);
    expect(status.counts.webhooks).toBe(2);
  });
});

describe('WebhooksModule', () => {
  it('registers a webhook with url and events', async () => {
    const { client, requests } = makeHarness();
    const webhooks = new WebhooksModule(client);

    const created = await webhooks.create({
      url: 'https://example.com/hook',
      events: ['credit.approved', 'credit.minted'],
    });

    expect(requests[0]).toMatchObject({ method: 'post', url: '/webhooks' });
    expect(created.id).toBe('wh-1');
  });

  it('lists registered webhooks', async () => {
    const { client, requests } = makeHarness();
    const webhooks = new WebhooksModule(client);

    const hooks = await webhooks.list();

    expect(requests[0]).toMatchObject({ method: 'get', url: '/webhooks' });
    expect(hooks).toHaveLength(1);
    expect(hooks[0].url).toBe('https://example.com/hook');
  });

  it('removes and tests a webhook by id', async () => {
    const { client, requests } = makeHarness();
    const webhooks = new WebhooksModule(client);

    await webhooks.remove('wh-1');
    await webhooks.test('wh-1');

    expect(requests[0]).toMatchObject({ method: 'delete', url: '/webhooks/wh-1' });
    expect(requests[1]).toMatchObject({ method: 'post', url: '/webhooks/wh-1/test' });
  });

  it('fetches delivery history with optional filters', async () => {
    const { client, requests } = makeHarness();
    const webhooks = new WebhooksModule(client);

    const deliveries = await webhooks.deliveries({ eventType: 'credit.approved', limit: 10 });

    expect(requests[0]).toMatchObject({ method: 'get', url: '/webhooks/deliveries' });
    expect(requests[0].params).toEqual({ eventType: 'credit.approved', limit: 10 });
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0].success).toBe(true);
  });

  it('omits empty delivery filters', async () => {
    const { client, requests } = makeHarness();
    const webhooks = new WebhooksModule(client);

    await webhooks.deliveries();

    expect(requests[0].params).toEqual({});
  });
});

describe('ReportingModule', () => {
  it('fetches a scope 3 report with json format by default', async () => {
    const { client, requests } = makeHarness();
    const reporting = new ReportingModule(client);

    const report = await reporting.getScope3Report();

    expect(requests[0]).toMatchObject({ method: 'get', url: '/reporting/scope3' });
    expect(requests[0].params).toEqual({ format: 'json' });
    expect(report.reportType).toBe('scope3');
    expect(report.summary.totalTonnesRetired).toBe(150);
    expect(report.lineItems[0].beneficiary).toBe('NetZero Corp');
  });

  it('passes a year filter through as a query param', async () => {
    const { client, requests } = makeHarness();
    const reporting = new ReportingModule(client);

    await reporting.getScope3Report({ year: 2026 });

    expect(requests[0].params).toEqual({ format: 'json', year: 2026 });
  });

  it('builds a CSV download URL with auth-independent query params', async () => {
    const { client } = makeHarness();
    const reporting = new ReportingModule(client);

    const url = reporting.getScope3CsvUrl({ year: 2026 });

    expect(url).toBe('http://api.test/reporting/scope3?format=csv&year=2026');
  });

  it('downloads the scope 3 CSV via fetch with the bearer token', async () => {
    const { client } = makeHarness();
    const reporting = new ReportingModule(client);
    client.setAuthToken('jwt-test-token');

    const originalFetch = global.fetch;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => new TextEncoder().encode('\uFEFFcredit_id,tonnes_retired\n7,100\n').buffer,
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    try {
      const csv = await reporting.downloadScope3Csv({ year: 2026 });

      expect(fetchMock).toHaveBeenCalledWith(
        'http://api.test/reporting/scope3?format=csv&year=2026',
        { headers: { Authorization: 'Bearer jwt-test-token' } },
      );
      expect(csv.startsWith('\uFEFF')).toBe(true);
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('throws when the CSV export fails', async () => {
    const { client } = makeHarness();
    const reporting = new ReportingModule(client);

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
    }) as unknown as typeof fetch;

    try {
      await expect(reporting.downloadScope3Csv()).rejects.toThrow(
        'Scope 3 CSV export failed with status 403',
      );
    } finally {
      global.fetch = originalFetch;
    }
  });
});

describe('BridgeModule', () => {
  const input = {
    sourceRegistry: 'VERRA' as const,
    sourceSerial: 'VCS-1500-00034567-2023',
    leaf: '3a2f' + '0'.repeat(60),
    merkleProof: ['4b1c' + '0'.repeat(60)],
    merkleRoot: '5c3d' + '0'.repeat(60),
    metadata: {
      projectId: 'VCS-1500-AMZ-001',
      methodology: 'VCS:VM0007',
      vintageStart: 1704067200,
      vintageEnd: 1735689600,
      tonnes: 10000000,
      geography: 'BR',
      serialPrefix: 'VCS-1500-',
    },
  };

  it('lists the bridge audit ledger with filters', async () => {
    const { client, requests } = makeHarness();
    const bridge = new BridgeModule(client);

    const res = await bridge.listRecords({ registry: 'VERRA', status: 'INBOUND', page: 2, limit: 10 });

    expect(requests[0]).toMatchObject({ method: 'get', url: '/bridge/records' });
    expect(requests[0].params).toEqual({ registry: 'VERRA', status: 'INBOUND', page: 2, limit: 10 });
    expect(res.data).toHaveLength(1);
    expect(res.data[0].status).toBe('INBOUND');
    expect(res.meta.total).toBe(1);
  });

  it('omits empty bridge ledger filters', async () => {
    const { client, requests } = makeHarness();
    const bridge = new BridgeModule(client);

    await bridge.listRecords();

    expect(requests[0].params).toEqual({});
  });

  it('bridges a credit in with the proof payload', async () => {
    const { client, requests } = makeHarness();
    const bridge = new BridgeModule(client);

    const record = await bridge.bridgeIn(input);

    expect(requests[0]).toMatchObject({ method: 'post', url: '/bridge/in' });
    expect(requests[0].data).toEqual(input);
    expect(record.creditId).toBe(7);
    expect(record.status).toBe('INBOUND');
    expect(record.bridger?.stellarPub).toBe('GWALLET');
  });

  it('bridges a credit back out by creditId', async () => {
    const { client, requests } = makeHarness();
    const bridge = new BridgeModule(client);

    const record = await bridge.bridgeOut(7);

    expect(requests[0]).toMatchObject({ method: 'post', url: '/bridge/credits/7/out' });
    expect(record.status).toBe('OUTBOUND');
    expect(record.txHash).toBe('tx-bridge-out');
  });

  it('reads the published registry root', async () => {
    const { client, requests } = makeHarness();
    const bridge = new BridgeModule(client);

    const root = await bridge.getRegistryRoot('VERRA');

    expect(requests[0]).toMatchObject({ method: 'get', url: '/bridge/registries/VERRA/root' });
    expect(root.blockHeight).toBe(24150000);
  });

  it('publishes a registry root as admin', async () => {
    const { client, requests } = makeHarness();
    const bridge = new BridgeModule(client);

    const result = await bridge.updateRegistryRoot('VERRA', {
      root: '5c3d' + '0'.repeat(60),
      blockHeight: 24150000,
    });

    expect(requests[0]).toMatchObject({ method: 'post', url: '/bridge/registries/VERRA/root' });
    expect(requests[0].data).toEqual({ root: '5c3d' + '0'.repeat(60), blockHeight: 24150000 });
    expect(result.txHash).toBe('tx-root-update');
  });
});

describe('RevenueSplitModule', () => {
  it('reads a project revenue config', async () => {
    const { client, requests } = makeHarness();
    const revenueSplit = new RevenueSplitModule(client);

    const config = await revenueSplit.getConfig('P-001');

    expect(requests[0]).toMatchObject({ method: 'get', url: '/revenue-split/P-001/config' });
    expect(config.projectId).toBe('P-001');
    expect(config.beneficiaries).toHaveLength(2);
    expect(config.protocolFeeBps).toBe(50);
  });

  it('configures beneficiaries as admin', async () => {
    const { client, requests } = makeHarness();
    const revenueSplit = new RevenueSplitModule(client);

    const result = await revenueSplit.configure('P-001', {
      beneficiaries: [
        { address: 'GBENEFICIARY1', bps: 6000 },
        { address: 'GBENEFICIARY2', bps: 4000 },
      ],
    });

    expect(requests[0]).toMatchObject({ method: 'post', url: '/revenue-split/P-001/config' });
    expect(requests[0].data).toEqual({
      beneficiaries: [
        { address: 'GBENEFICIARY1', bps: 6000 },
        { address: 'GBENEFICIARY2', bps: 4000 },
      ],
    });
    expect(result.txHash).toBe('tx-configure');
  });

  it('distributes a payment', async () => {
    const { client, requests } = makeHarness();
    const revenueSplit = new RevenueSplitModule(client);

    const result = await revenueSplit.distribute('P-001', {
      asset: 'GUSDC',
      amount: 1000000000,
    });

    expect(requests[0]).toMatchObject({ method: 'post', url: '/revenue-split/P-001/distribute' });
    expect(requests[0].data).toEqual({ asset: 'GUSDC', amount: 1000000000 });
    expect(result.txHash).toBe('tx-distribute');
  });
});

describe('VerifiersModule', () => {
  it('registers a verifier with stake', async () => {
    const { client, requests } = makeHarness();
    const verifiers = new VerifiersModule(client);

    const result = await verifiers.register({ stake: 50000, credentials: 'https://credentials.example.com' });
    expect(requests[0]).toMatchObject({
      method: 'post',
      url: '/verifiers/register',
      data: { stake: 50000, credentials: 'https://credentials.example.com' },
    });
    expect(result.id).toBe('v-1');
    expect(result.stake).toBe(50000);
  });

  it('lists registered verifiers', async () => {
    const { client, requests } = makeHarness();
    const verifiers = new VerifiersModule(client);

    const list = await verifiers.list();
    expect(requests[0]).toMatchObject({ method: 'get', url: '/verifiers' });
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('v-1');
  });

  it('gets pending credits for verifiers to review', async () => {
    const { client, requests } = makeHarness();
    const verifiers = new VerifiersModule(client);

    const credits = await verifiers.getPendingCredits();
    expect(requests[0]).toMatchObject({ method: 'get', url: '/verifiers/pending' });
    expect(credits).toHaveLength(1);
    expect(credits[0].status).toBe('PENDING');
  });

  it('gets a verifier profile by id', async () => {
    const { client, requests } = makeHarness();
    const verifiers = new VerifiersModule(client);

    const profile = await verifiers.get('v-1');
    expect(requests[0]).toMatchObject({ method: 'get', url: '/verifiers/v-1' });
    expect(profile.id).toBe('v-1');
    expect(profile.totalApprovals).toBe(5);
  });

  it('gets verifier approvals history', async () => {
    const { client, requests } = makeHarness();
    const verifiers = new VerifiersModule(client);

    const approvals = await verifiers.getApprovals('v-1');
    expect(requests[0]).toMatchObject({ method: 'get', url: '/verifiers/v-1/approvals' });
    expect(approvals).toHaveLength(1);
    expect(approvals[0].decision).toBe('APPROVED');
  });

  it('sends verifier heartbeat', async () => {
    const { client, requests } = makeHarness();
    const verifiers = new VerifiersModule(client);

    const result = await verifiers.heartbeat('v-1');
    expect(requests[0]).toMatchObject({ method: 'post', url: '/verifiers/v-1/heartbeat' });
    expect(result.id).toBe('v-1');
    expect(result.heartbeatAt).toBeDefined();
  });
});

describe('AdminModule', () => {
  it('slashes a verifier stake', async () => {
    const { client, requests } = makeHarness();
    const admin = new AdminModule(client);

    await admin.slashVerifier('GVERIFIER1', 5000);
    expect(requests[0]).toMatchObject({
      method: 'post',
      url: '/admin/verifiers/slash',
      data: { address: 'GVERIFIER1', amount: 5000 },
    });
  });
});

describe('CertificatesModule', () => {
  it('throws on non-ok downloadPdf responses', async () => {
    const { client } = makeHarness();
    const { CertificatesModule } = await import('../src/certificates');
    const certs = new CertificatesModule(client);

    const origFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
    }) as never;

    try {
      await expect(certs.downloadPdf('missing-cert')).rejects.toThrow(
        'Failed to download certificate PDF (404 Not Found)',
      );
    } finally {
      global.fetch = origFetch;
    }
  });
});
