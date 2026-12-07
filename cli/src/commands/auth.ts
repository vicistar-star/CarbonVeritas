import { Command } from 'commander';
import { CarbonVeritasClient } from '@carbonveritas/sdk';

function getClient(): CarbonVeritasClient {
  return new CarbonVeritasClient({
    apiUrl: process.env.CV_API_URL,
    network: process.env.CV_NETWORK as 'testnet' | 'mainnet' | 'futurenet',
    authToken: process.env.CV_AUTH_TOKEN,
  });
}

export function registerAuthCommands(program: Command): void {
  const auth = program
    .command('auth')
    .description('Authenticate with the CarbonVeritas API using SEP-10');

  auth
    .command('login')
    .description('Authenticate with a Stellar secret key and obtain a JWT')
    .option('--secret <secret>', 'Stellar secret key (S...), or set CV_WALLET_SECRET')
    .action(async (opts: { secret?: string }) => {
      const secret = opts.secret ?? process.env.CV_WALLET_SECRET;
      if (!secret) {
        console.error('Error: pass --secret <S...> or set CV_WALLET_SECRET');
        process.exit(1);
      }
      const client = getClient();
      const session = await client.authenticateWithKeypair(secret);
      console.log(JSON.stringify(session, null, 2));
      console.error(`\nExport token:\n  export CV_AUTH_TOKEN="${session.accessToken}"`);
    });

  auth
    .command('status')
    .description('Check whether CV_AUTH_TOKEN is set and valid against the API')
    .action(async () => {
      const token = process.env.CV_AUTH_TOKEN;
      if (!token) {
        console.log(JSON.stringify({ authenticated: false, reason: 'CV_AUTH_TOKEN not set' }));
        return;
      }
      const client = getClient();
      const health = await client.health();
      console.log(JSON.stringify({ authenticated: true, apiStatus: health.status }));
    });
}
