import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

@Injectable()
export class IpfsService {
  private readonly logger = new Logger(IpfsService.name);
  private readonly localStore = new Map<string, Record<string, unknown>>();
  private warnedFallback = false;

  constructor(private readonly config: ConfigService) {}

  private get pinataJwt(): string | undefined {
    return this.config?.get?.<string>('PINATA_JWT');
  }

  private get pinataApiKey(): string | undefined {
    return this.config?.get?.<string>('PINATA_API_KEY');
  }

  private get pinataApiSecret(): string | undefined {
    return this.config?.get?.<string>('PINATA_API_SECRET');
  }

  private get gatewayUrl(): string {
    return (
      this.config?.get?.<string>('IPFS_GATEWAY_URL') ??
      'https://gateway.pinata.cloud/ipfs'
    ).replace(/\/+$/, '');
  }

  private authHeaders(): Record<string, string> | null {
    if (this.pinataJwt) {
      return { Authorization: `Bearer ${this.pinataJwt}` };
    }
    if (this.pinataApiKey && this.pinataApiSecret) {
      return {
        pinata_api_key: this.pinataApiKey,
        pinata_api_secret: this.pinataApiSecret,
      };
    }
    return null;
  }

  private deterministicCid(content: Buffer | string): string {
    const digest = crypto.createHash('sha256').update(content).digest('hex');
    return `bafy${digest.slice(0, 55)}`;
  }

  private warnDevFallback() {
    if (!this.warnedFallback) {
      this.warnedFallback = true;
      this.logger.warn(
        'Pinata credentials not configured; using deterministic SHA-256 local IPFS fallback',
      );
    }
  }

  async pinFile(
    buffer: Buffer,
    fileName: string,
    metadata?: Record<string, unknown>,
  ): Promise<{ ipfsHash: string; pinSize: number; timestamp: string }> {
    this.logger.log(`pinFile: ${fileName}`);
    const headers = this.authHeaders();
    if (!headers) {
      this.warnDevFallback();
      return {
        ipfsHash: this.deterministicCid(buffer),
        pinSize: buffer.length,
        timestamp: new Date().toISOString(),
      };
    }

    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(buffer)]), fileName);
    if (metadata) {
      form.append(
        'pinataMetadata',
        JSON.stringify({ name: fileName, keyvalues: metadata }),
      );
    }

    const res = await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS', {
      method: 'POST',
      headers,
      body: form,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Pinata pinFile failed (${res.status}): ${text}`);
    }
    const body = (await res.json()) as {
      IpfsHash: string;
      PinSize: number;
      Timestamp: string;
    };
    return {
      ipfsHash: body.IpfsHash,
      pinSize: body.PinSize,
      timestamp: body.Timestamp,
    };
  }

  async pinJson(
    data: Record<string, unknown>,
    metadata?: Record<string, unknown>,
  ): Promise<{ ipfsHash: string; pinSize: number; timestamp: string }> {
    this.logger.log('pinJson');
    const serialized = JSON.stringify(data);
    const headers = this.authHeaders();
    if (!headers) {
      this.warnDevFallback();
      const cid = this.deterministicCid(serialized);
      this.localStore.set(cid, data);
      return {
        ipfsHash: cid,
        pinSize: Buffer.byteLength(serialized, 'utf-8'),
        timestamp: new Date().toISOString(),
      };
    }

    const res = await fetch('https://api.pinata.cloud/pinning/pinJSONToIPFS', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pinataContent: data,
        pinataMetadata: metadata ? { keyvalues: metadata } : undefined,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Pinata pinJson failed (${res.status}): ${text}`);
    }
    const body = (await res.json()) as {
      IpfsHash: string;
      PinSize: number;
      Timestamp: string;
    };
    return {
      ipfsHash: body.IpfsHash,
      pinSize: body.PinSize,
      timestamp: body.Timestamp,
    };
  }

  async fetch(ipfsHash: string): Promise<Record<string, unknown>> {
    this.logger.log(`fetch: ${ipfsHash}`);
    if (this.localStore.has(ipfsHash)) {
      return this.localStore.get(ipfsHash)!;
    }
    if (!this.authHeaders()) {
      return {};
    }
    const res = await fetch(`${this.gatewayUrl}/${ipfsHash}`);
    if (!res.ok) {
      throw new Error(`IPFS fetch failed (${res.status}) for ${ipfsHash}`);
    }
    return (await res.json()) as Record<string, unknown>;
  }

  async unpin(ipfsHash: string): Promise<boolean> {
    this.logger.log(`unpin: ${ipfsHash}`);
    this.localStore.delete(ipfsHash);
    const headers = this.authHeaders();
    if (!headers) {
      return true;
    }
    const res = await fetch(
      `https://api.pinata.cloud/pinning/unpin/${ipfsHash}`,
      { method: 'DELETE', headers },
    );
    return res.ok;
  }
}
