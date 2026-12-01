import type { BackupArchive } from '../db/database';

export const PBKDF2_ITERATIONS = 250_000;
const VAULT_MAGIC = 'FFM_VAULT_VERIFIED_V1';

export interface EncryptedEnvelope {
  v: 1;
  alg: 'AES-GCM';
  iv: string;
  ct: string;
}

export interface VaultMetaRecord {
  id: 'vault_meta';
  version: 1;
  saltBase64: string;
  iterations: number;
  verifier: EncryptedEnvelope;
  passkeyLength: number;
  createdAt: string;
  updatedAt: string;
}

export interface EncryptedStoreRecord {
  id: string;
  __enc: true;
  v: 1;
  iv: string;
  ct: string;
}

export interface EncryptedBackupArchive {
  format: 'FamilyFinanceEncryptedBackup';
  version: 1;
  cipher: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
  exportedAt: string;
  includesPdfs: boolean;
}

function getCryptoSubtle(): SubtleCrypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API is required for encrypted vault storage.');
  }
  return globalThis.crypto.subtle;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function validatePasskeyFormat(passkey: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = passkey.trim();
  if (trimmed.length < 6 || trimmed.length > 32) {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Passkey must be 6 to 32 characters (6 digits or alphanumeric passkey).',
    };
  }
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Passkey cannot contain spaces.',
    };
  }
  return { valid: true, normalized: trimmed };
}

export function generateSaltBase64(): string {
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  return bytesToBase64(salt);
}

export async function deriveAesKey(
  passkey: string,
  saltBase64: string,
  iterations = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const subtle = getCryptoSubtle();
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    enc.encode(passkey),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const salt = base64ToBytes(saltBase64);
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptJsonPayload(
  payload: unknown,
  key: CryptoKey
): Promise<EncryptedEnvelope> {
  const subtle = getCryptoSubtle();
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    encoded
  );
  return {
    v: 1,
    alg: 'AES-GCM',
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(encryptedBuf)),
  };
}

export async function decryptJsonPayload<T>(
  envelope: EncryptedEnvelope,
  key: CryptoKey
): Promise<T> {
  const subtle = getCryptoSubtle();
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  const decryptedBuf = await subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    ct.buffer as ArrayBuffer
  );
  const jsonStr = new TextDecoder().decode(decryptedBuf);
  return JSON.parse(jsonStr) as T;
}

export async function createVaultMetaWithKey(passkey: string): Promise<{
  meta: VaultMetaRecord;
  key: CryptoKey;
}> {
  const check = validatePasskeyFormat(passkey);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid passkey format.');
  }
  const saltBase64 = generateSaltBase64();
  const key = await deriveAesKey(check.normalized, saltBase64, PBKDF2_ITERATIONS);
  const now = new Date().toISOString();
  const verifier = await encryptJsonPayload(
    { magic: VAULT_MAGIC, createdAt: now },
    key
  );
  return {
    key,
    meta: {
      id: 'vault_meta',
      version: 1,
      saltBase64,
      iterations: PBKDF2_ITERATIONS,
      verifier,
      passkeyLength: check.normalized.length,
      createdAt: now,
      updatedAt: now,
    },
  };
}

export async function verifyPasskeyAgainstMeta(
  passkey: string,
  meta: VaultMetaRecord
): Promise<CryptoKey> {
  const key = await deriveAesKey(
    passkey.trim(),
    meta.saltBase64,
    meta.iterations || PBKDF2_ITERATIONS
  );
  try {
    const decoded = await decryptJsonPayload<{ magic: string }>(
      meta.verifier,
      key
    );
    if (!decoded || decoded.magic !== VAULT_MAGIC) {
      throw new Error('Invalid vault verifier.');
    }
    return key;
  } catch {
    throw new Error('Incorrect passkey. Unable to unlock encrypted database.');
  }
}

export function isEncryptedStoreRecord(val: unknown): val is EncryptedStoreRecord {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  return (
    obj.__enc === true &&
    typeof obj.id === 'string' &&
    typeof obj.iv === 'string' &&
    typeof obj.ct === 'string'
  );
}

export async function encryptStoreRecord<T extends { id: string }>(
  record: T,
  key: CryptoKey
): Promise<EncryptedStoreRecord> {
  const env = await encryptJsonPayload(record, key);
  return {
    id: record.id,
    __enc: true,
    v: 1,
    iv: env.iv,
    ct: env.ct,
  };
}

export async function decryptStoreRecord<T extends { id: string }>(
  raw: unknown,
  key: CryptoKey
): Promise<T> {
  if (isEncryptedStoreRecord(raw)) {
    return decryptJsonPayload<T>(
      { v: 1, alg: 'AES-GCM', iv: raw.iv, ct: raw.ct },
      key
    );
  }
  return raw as T;
}

export async function encryptBackupArchive(
  archive: BackupArchive,
  passkey: string
): Promise<EncryptedBackupArchive> {
  const check = validatePasskeyFormat(passkey);
  if (!check.valid) {
    throw new Error(check.error || 'Valid passkey is required to encrypt backup.');
  }
  const salt = generateSaltBase64();
  const key = await deriveAesKey(check.normalized, salt, PBKDF2_ITERATIONS);
  const env = await encryptJsonPayload(archive, key);
  return {
    format: 'FamilyFinanceEncryptedBackup',
    version: 1,
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt,
    iv: env.iv,
    ciphertext: env.ct,
    exportedAt: archive.exportedAt,
    includesPdfs: archive.includesPdfs,
  };
}

export async function decryptBackupArchive(
  encrypted: EncryptedBackupArchive,
  passkey: string
): Promise<BackupArchive> {
  if (
    !encrypted ||
    encrypted.format !== 'FamilyFinanceEncryptedBackup' ||
    !encrypted.salt ||
    !encrypted.iv ||
    !encrypted.ciphertext
  ) {
    throw new Error('Invalid encrypted backup structure.');
  }
  const key = await deriveAesKey(
    passkey.trim(),
    encrypted.salt,
    encrypted.iterations || PBKDF2_ITERATIONS
  );
  try {
    return await decryptJsonPayload<BackupArchive>(
      {
        v: 1,
        alg: 'AES-GCM',
        iv: encrypted.iv,
        ct: encrypted.ciphertext,
      },
      key
    );
  } catch {
    throw new Error('Incorrect passkey for this encrypted backup file.');
  }
}
