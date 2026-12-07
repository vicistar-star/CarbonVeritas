import { stellarConfig } from './stellar';

export interface WalletInfo {
  publicKey: string;
  isConnected: boolean;
}

async function getFreighterModule() {
  try {
    return await import('@stellar/freighter-api');
  } catch {
    throw new Error('Freighter extension not detected. Please install Freighter wallet.');
  }
}

export async function isFreighterInstalled(): Promise<boolean> {
  try {
    const freighter = await getFreighterModule();
    const result = await freighter.isConnected();
    return !!(result && (result as { isConnected?: boolean }).isConnected);
  } catch {
    return false;
  }
}

export async function connectWallet(): Promise<WalletInfo> {
  const freighter = await getFreighterModule();
  const result = await freighter.requestAccess();
  if (typeof result === 'string') {
    if (!result) throw new Error('Freighter did not return a public key');
    return { publicKey: result, isConnected: true };
  }
  const obj = result as { address?: string; error?: { message?: string } | string };
  if (obj?.error) {
    const msg =
      typeof obj.error === 'string'
        ? obj.error
        : obj.error.message ?? 'Freighter access denied';
    throw new Error(msg);
  }
  const publicKey = obj?.address ?? '';
  if (!publicKey) {
    throw new Error('Freighter did not return a wallet address');
  }
  return {
    publicKey,
    isConnected: true,
  };
}

export async function disconnectWallet(): Promise<void> {
  // Freighter API does not expose disconnect
}

export async function getPublicKey(): Promise<string | null> {
  try {
    const freighter = await getFreighterModule();
    const result = await freighter.getAddress();
    if (typeof result === 'string') return result || null;
    const obj = result as { address?: string; error?: unknown };
    if (obj?.error) return null;
    if (obj && typeof obj.address === 'string' && obj.address) {
      return obj.address;
    }
    return null;
  } catch {
    return null;
  }
}

export async function signTransaction(
  xdr: string,
  opts?: { network?: string },
): Promise<string> {
  const freighter = await getFreighterModule();
  const network = opts?.network ?? stellarConfig.getNetwork().networkPassphrase;
  const result = await freighter.signTransaction(xdr, { networkPassphrase: network });
  if (typeof result === 'string') {
    if (!result) throw new Error('Freighter returned an empty signature');
    return result;
  }
  const obj = result as {
    signedTxXdr?: string;
    error?: { message?: string } | string;
  };
  if (obj?.error) {
    const msg =
      typeof obj.error === 'string'
        ? obj.error
        : obj.error.message ?? 'Transaction signing declined';
    throw new Error(msg);
  }
  if (!obj?.signedTxXdr) {
    throw new Error('Freighter did not return a signed transaction');
  }
  return obj.signedTxXdr;
}

export async function getNetworkDetails(): Promise<{ network: string; networkPassphrase: string }> {
  try {
    const freighter = await getFreighterModule();
    if (typeof freighter.getNetworkDetails === 'function') {
      const details = (await freighter.getNetworkDetails()) as {
        network?: string;
        networkPassphrase?: string;
        error?: unknown;
      };
      if (details && !details.error && details.networkPassphrase) {
        return {
          network: details.network ?? stellarConfig.getNetwork().network,
          networkPassphrase: details.networkPassphrase,
        };
      }
    }
  } catch {
    // Fall back to configured network
  }
  const config = stellarConfig.getNetwork();
  return {
    network: config.network,
    networkPassphrase: config.networkPassphrase,
  };
}
