export type SnapshotScope = 'config' | 'full';

export interface EncryptedSnapshotEnvelope {
  format: 'LA501-ENCRYPTED-SNAPSHOT-V1';
  scope: SnapshotScope;
  createdAt: string;
  exportedBy: {
    actorName: string;
    actorCode: string;
    role: string;
  };
  kdf: {
    algorithm: 'PBKDF2';
    hash: 'SHA-256';
    iterations: number;
    salt: string;
  };
  cipher: {
    algorithm: 'AES-GCM';
    keyLength: 256;
    iv: string;
  };
  payload: string;
}

const PBKDF2_ITERATIONS = 210_000;
const MIN_PASSPHRASE_LENGTH = 10;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return window.btoa(binary);
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digestInput = new Uint8Array(bytes.byteLength);
  digestInput.set(bytes);
  const digest = await window.crypto.subtle.digest('SHA-256', digestInput);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveAesGcmKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const saltBuffer = new Uint8Array(salt.byteLength);
  saltBuffer.set(salt);
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}

export function validateBackupPassphrase(
  passphrase: string,
  confirmation: string,
): { valid: boolean; error?: string } {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    return {
      valid: false,
      error: `يجب أن تتكون عبارة المرور من ${MIN_PASSPHRASE_LENGTH} أحرف على الأقل.`,
    };
  }
  if (passphrase !== confirmation) {
    return {
      valid: false,
      error: 'عبارة المرور وتأكيدها غير متطابقتين.',
    };
  }
  return { valid: true };
}

export async function createEncryptedSnapshotFile(params: {
  scope: SnapshotScope;
  passphrase: string;
  actorName: string;
  actorCode: string;
  role: string;
  data: Record<string, unknown>;
}): Promise<{
  envelope: EncryptedSnapshotEnvelope;
  fileName: string;
  checksumPrefix: string;
}> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('واجهة التشفير (Web Crypto API) غير متوفرة في هذا المتصفح.');
  }

  const createdAt = new Date().toISOString();
  const encoder = new TextEncoder();

  const dataJson = JSON.stringify(params.data);
  const checksumSha256 = await sha256Hex(encoder.encode(dataJson));

  const plaintextPayload = JSON.stringify({
    schema: 'la501-disaster-recovery-v1',
    scope: params.scope,
    createdAt,
    checksumSha256,
    data: params.data,
  });

  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesGcmKey(params.passphrase, salt, PBKDF2_ITERATIONS, ['encrypt']);

  const ivBuffer = new Uint8Array(iv.byteLength);
  ivBuffer.set(iv);

  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBuffer },
    key,
    encoder.encode(plaintextPayload),
  );

  const envelope: EncryptedSnapshotEnvelope = {
    format: 'LA501-ENCRYPTED-SNAPSHOT-V1',
    scope: params.scope,
    createdAt,
    exportedBy: {
      actorName: params.actorName,
      actorCode: params.actorCode,
      role: params.role,
    },
    kdf: {
      algorithm: 'PBKDF2',
      hash: 'SHA-256',
      iterations: PBKDF2_ITERATIONS,
      salt: bytesToBase64(salt),
    },
    cipher: {
      algorithm: 'AES-GCM',
      keyLength: 256,
      iv: bytesToBase64(iv),
    },
    payload: bytesToBase64(new Uint8Array(encryptedBuffer)),
  };

  const stamp = createdAt.slice(0, 16).replace(/[:T]/g, '-');
  const fileName = `la501-${params.scope === 'full' ? 'full-snapshot' : 'config-backup'}-${stamp}.enc.json`;

  return {
    envelope,
    fileName,
    checksumPrefix: checksumSha256.slice(0, 12),
  };
}
