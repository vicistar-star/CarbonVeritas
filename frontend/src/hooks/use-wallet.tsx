'use client';

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import * as freighter from '@/lib/freighter';
import {
  setAuthToken,
  setRefreshToken,
  requestAuthChallenge,
  submitAuthChallenge,
} from '@/lib/api';
import type { WalletInfo } from '@/lib/freighter';

interface WalletContextType {
  wallet: WalletInfo | null;
  isConnecting: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
}

const WalletContext = createContext<WalletContextType>({
  wallet: null,
  isConnecting: false,
  error: null,
  connect: async () => {},
  disconnect: async () => {},
});

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallet, setWallet] = useState<WalletInfo | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    checkConnection();
  }, []);

  async function checkConnection() {
    try {
      const token =
        typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      if (!token) return;
      const installed = await freighter.isFreighterInstalled();
      if (installed) {
        const pk = await freighter.getPublicKey();
        if (pk) {
          setWallet({ publicKey: pk, isConnected: true });
        }
      }
    } catch {
      // Freighter not available
    }
  }

  const connect = useCallback(async () => {
    setIsConnecting(true);
    setError(null);
    try {
      const info = await freighter.connectWallet();
      const { challengeId, transaction } = await requestAuthChallenge(info.publicKey);
      const signedChallenge = await freighter.signTransaction(transaction);
      const session = await submitAuthChallenge(info.publicKey, signedChallenge, challengeId);
      setAuthToken(session.accessToken);
      setRefreshToken(session.refreshToken ?? null);
      setWallet(info);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to connect wallet';
      setError(message);
      setWallet(null);
      setAuthToken(null);
      setRefreshToken(null);
      console.error('Failed to connect wallet:', err);
      throw err;
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    await freighter.disconnectWallet();
    setWallet(null);
    setError(null);
    setAuthToken(null);
    setRefreshToken(null);
  }, []);

  return (
    <WalletContext.Provider value={{ wallet, isConnecting, error, connect, disconnect }}>
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  return useContext(WalletContext);
}
