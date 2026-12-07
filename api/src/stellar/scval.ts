import {
  Address,
  ScInt,
  StrKey,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk';

/**
 * Low-level ScVal encoding helpers matching the `#[contracttype]` structs
 * declared in `contracts/shared/src/credit_metadata.rs`.
 *
 * soroban-sdk encodes named `#[contracttype]` structs as `ScVal::Map` with
 * alphabetically sorted `ScVal::Symbol` keys, `Option<T>` as `ScVal::Void`
 * (None) or unwrapped `T` (Some), and `#[repr(u32)]` enums as `ScVal::U32`.
 */

export type RawScVal = xdr.ScVal;

export function scAddress(addr: string): RawScVal {
  if (
    !StrKey.isValidEd25519PublicKey(addr) &&
    !StrKey.isValidContract(addr)
  ) {
    throw new Error(`Invalid Stellar address: ${addr}`);
  }
  return new Address(addr).toScVal();
}

export function scString(value: string): RawScVal {
  return xdr.ScVal.scvString(value);
}

export function scU32(value: number): RawScVal {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`Invalid u32 value: ${value}`);
  }
  return xdr.ScVal.scvU32(value);
}

export function scU64(value: number | bigint): RawScVal {
  if (typeof value !== 'bigint' && !Number.isInteger(value)) {
    throw new Error(`Invalid u64 value: ${value}`);
  }
  return xdr.ScVal.scvU64(xdr.Uint64.fromString(String(value)));
}

export function scI128(value: number | bigint): RawScVal {
  return new ScInt(value).toI128();
}

export function scBool(value: boolean): RawScVal {
  return xdr.ScVal.scvBool(value);
}

/** BytesN<32> from a 64-character hex string. */
export function scBytes32(hex: string): RawScVal {
  const buf = hexToBytes(hex);
  if (buf.length !== 32) {
    throw new Error(`BytesN<32> requires 32 bytes, got ${buf.length}`);
  }
  return xdr.ScVal.scvBytes(buf);
}

/** Option<u64>: None is ScVal::Void, Some(n) is the unwrapped u64 ScVal. */
export function scOptionU64(value: number | bigint | null | undefined): RawScVal {
  if (value === null || value === undefined) {
    return xdr.ScVal.scvVoid();
  }
  return scU64(value);
}

/** Named `#[contracttype]` struct encoded as `ScVal::Map` with sorted symbol keys. */
export function scMapStruct(entries: Record<string, RawScVal>): RawScVal {
  const sortedKeys = Object.keys(entries).sort();
  return xdr.ScVal.scvMap(
    sortedKeys.map(
      (k) =>
        new xdr.ScMapEntry({
          key: xdr.ScVal.scvSymbol(k),
          val: entries[k],
        }),
    ),
  );
}

/** Tuple/legacy struct: `ScVal::Vec` of fields in declaration order. */
export function scStruct(fields: RawScVal[]): RawScVal {
  return xdr.ScVal.scvVec(fields);
}

/** Generic Vec<T> from already-encoded element ScVals. */
export function scVec(elements: RawScVal[]): RawScVal {
  return xdr.ScVal.scvVec(elements);
}

/** Option<String>: ScVal::Void for None, unwrapped String for Some. */
export function scOptionString(
  value: string | null | undefined,
): RawScVal {
  return value === null || value === undefined
    ? xdr.ScVal.scvVoid()
    : scString(value);
}

/** Option<i128>: ScVal::Void for None, unwrapped i128 for Some. */
export function scOptionI128(
  value: number | bigint | null | undefined,
): RawScVal {
  return value === null || value === undefined
    ? xdr.ScVal.scvVoid()
    : scI128(value);
}

/** Vec<BytesN<32>> from a list of 64-char hex strings. */
export function scVecBytes32(hexList: string[]): RawScVal {
  return xdr.ScVal.scvVec(hexList.map(scBytes32));
}

export function bytesToHex(buf: Buffer | Uint8Array): string {
  return Buffer.from(buf).toString('hex');
}

export function hexToBytes(hex: string): Buffer {
  if (!/^[0-9a-fA-F]*$/.test(hex) || hex.length % 2 !== 0) {
    throw new Error(`Invalid hex string: ${hex}`);
  }
  return Buffer.from(hex, 'hex');
}

export const METADATA_FIELDS = [
  'projectId',
  'methodology',
  'vintageStart',
  'vintageEnd',
  'tonnes',
  'geography',
  'serialPrefix',
  'sdgFlags',
  'permanenceRating',
  'bufferContributionPct',
  'additionalityType',
  'ipfsHash',
  'status',
  'createdAt',
  'tokenId',
] as const;

export type CreditMetadataInput = {
  projectId?: string;
  methodology?: string;
  vintageStart?: number | bigint;
  vintageEnd?: number | bigint;
  tonnes?: number | bigint;
  geography?: string;
  serialPrefix?: string;
  sdgFlags?: number;
  permanenceRating?: number;
  bufferContributionPct?: number;
  additionalityType?: number;
  ipfsHash?: string;
  status?: number;
  createdAt?: number | bigint;
  tokenId?: string;
};

/**
 * Encode a `CreditMetadata` struct. The contract overwrites `status`,
 * `created_at`, `ipfs_hash` and `token_id` on submission, so those can be
 * omitted or left empty when building a submission argument.
 */
export function toCreditMetadataScVal(input: CreditMetadataInput): RawScVal {
  return scMapStruct({
    additionality_type: scU32(input.additionalityType ?? 0),
    buffer_contribution_pct: scU32(input.bufferContributionPct ?? 0),
    created_at: scU64(input.createdAt ?? 0),
    geography: scString(input.geography ?? ''),
    ipfs_hash: scString(input.ipfsHash ?? ''),
    methodology: scString(input.methodology ?? ''),
    permanence_rating: scU32(input.permanenceRating ?? 0),
    project_id: scString(input.projectId ?? ''),
    sdg_flags: scU32(input.sdgFlags ?? 0),
    serial_prefix: scString(input.serialPrefix ?? ''),
    status: scU32(input.status ?? 0),
    token_id: input.tokenId
      ? scBytes32(input.tokenId)
      : xdr.ScVal.scvBytes(Buffer.alloc(32)),
    tonnes: scI128(input.tonnes ?? 0),
    vintage_end: scU64(input.vintageEnd ?? 0),
    vintage_start: scU64(input.vintageStart ?? 0),
  });
}

export const APPROVAL_FIELDS = [
  'verifier',
  'approved',
  'timestamp',
  'comments',
] as const;

export const OFFER_FIELDS = [
  'offerId',
  'seller',
  'creditId',
  'pricePerTonne',
  'amount',
  'filled',
  'currency',
  'expiry',
  'createdAt',
  'status',
] as const;

export const RETIREMENT_FIELDS = [
  'creditId',
  'retiredBy',
  'beneficiary',
  'reason',
  'accountingPeriod',
  'tonnesRetired',
  'txHash',
  'ledgerSequence',
  'timestamp',
  'certificateHash',
] as const;

export const VERIFIER_FIELDS = [
  'address',
  'totalStaked',
  'reputationScore',
  'approvalCount',
  'rejectionCount',
  'lastHeartbeat',
  'registeredAt',
] as const;

export const REGISTRY_ROOT_FIELDS = [
  'root',
  'blockHeight',
  'updatedAt',
] as const;

export const REVENUE_CONFIG_FIELDS = [
  'projectId',
  'beneficiaries',
  'protocolFeeBps',
] as const;

const CONFIG_FIELDS = [
  'admin',
  'verifierThreshold',
  'verifierQuorum',
  'approvalWindow',
  'protocolFeeBps',
  'bufferPoolPct',
] as const;

export const CONFIG_FIELDS_MAP = CONFIG_FIELDS;

function snakeToCamel(key: string): string {
  return key.replace(/_([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

/**
 * Decode a struct `ScVal::Map` (or legacy `ScVal::Vec`) into a plain object
 * with camelCase keys.
 */
function decodeStruct(fields: readonly string[], sv: RawScVal): Record<string, unknown> {
  const values = scValToNative(sv);
  if (Array.isArray(values)) {
    return zipNativeFields(fields, values);
  }
  if (values && typeof values === 'object') {
    const raw = values as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      out[snakeToCamel(k)] = v;
    }
    return out;
  }
  throw new Error(`Expected struct Map or Vec, got ${typeof values}`);
}

/**
 * Map an already-decoded native struct array (from `scValToNative`) onto a
 * field-name map. Used when a contract call returns the struct as a native
 * value rather than a raw ScVal.
 */
export function zipNativeFields(
  fields: readonly string[],
  values: unknown[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  fields.forEach((name, i) => {
    out[name] = i < values.length ? values[i] : undefined;
  });
  return out;
}

export function decodeCreditMetadata(sv: RawScVal): Record<string, unknown> {
  return decodeStruct(METADATA_FIELDS, sv);
}

export function decodeApprovalRecord(sv: RawScVal): Record<string, unknown> {
  return decodeStruct(APPROVAL_FIELDS, sv);
}

export function decodeOffer(sv: RawScVal): Record<string, unknown> {
  return decodeStruct(OFFER_FIELDS, sv);
}

export function decodeRetirementRecord(sv: RawScVal): Record<string, unknown> {
  return decodeStruct(RETIREMENT_FIELDS, sv);
}

export function decodeVerifier(sv: RawScVal): Record<string, unknown> {
  return decodeStruct(VERIFIER_FIELDS, sv);
}

export function decodeRegistryRoot(sv: RawScVal): Record<string, unknown> {
  return decodeStruct(REGISTRY_ROOT_FIELDS, sv);
}

/**
 * Decode a `RevenueConfig` struct and normalize the nested
 * `Vec<(Address, u32)>` beneficiaries into `{ address, bps }` objects.
 */
export function decodeRevenueConfig(sv: RawScVal): Record<string, unknown> {
  const decoded = decodeStruct(REVENUE_CONFIG_FIELDS, sv);
  const beneficiaries = Array.isArray(decoded.beneficiaries)
    ? decoded.beneficiaries.map((row) => {
        const pair = Array.isArray(row) ? row : [];
        return { address: String(pair[0] ?? ''), bps: Number(pair[1] ?? 0) };
      })
    : [];
  return {
    projectId: String(decoded.projectId ?? ''),
    beneficiaries,
    protocolFeeBps:
      typeof decoded.protocolFeeBps === 'bigint'
        ? Number(decoded.protocolFeeBps)
        : decoded.protocolFeeBps,
  };
}

export function decodeContractConfig(sv: RawScVal): Record<string, unknown> {
  return decodeStruct(CONFIG_FIELDS, sv);
}

export function decodeNative(sv: RawScVal): unknown {
  return scValToNative(sv);
}

export function bigintToNumber(value: unknown): unknown {
  return typeof value === 'bigint' ? Number(value) : value;
}

/** Convenience: `Option<BytesN<32>>` → hex string or null. */
export function decodeOptionBytes32Hex(sv: RawScVal): string | null {
  const native = scValToNative(sv);
  if (native === null || native === undefined) return null;
  if (Array.isArray(native)) {
    if (native.length === 0) return null;
    const first = native[0];
    return first instanceof Buffer || first instanceof Uint8Array
      ? bytesToHex(first)
      : null;
  }
  return native instanceof Buffer || native instanceof Uint8Array
    ? bytesToHex(native)
    : null;
}
