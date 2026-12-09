import { AuthUser, StoreId, UserRole } from '../types';

export const SESSION_COOKIE_NAME = 'haritha_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload {
  id: string;
  username: string;
  role: UserRole;
  storeId: StoreId | null;
  storeName: string;
  tokenVersion: number;
  exp: number;
}

function getSigningSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.SESSION_SECRET ||
    'haritha-enterprises-quotation-signing-secret-v2'
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function importHmacKey(): Promise<CryptoKey> {
  const secretBytes = new TextEncoder().encode(getSigningSecret());
  return globalThis.crypto.subtle.importKey(
    'raw',
    secretBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

/**
 * Creates an HMAC-SHA256 signed session token (compatible with both Edge Middleware and Node APIs).
 */
export async function signSessionToken(user: AuthUser): Promise<string> {
  const payload: SessionPayload = {
    id: user.id,
    username: user.username,
    role: user.role,
    storeId: user.storeId,
    storeName: user.storeName,
    tokenVersion: typeof user.tokenVersion === 'number' ? user.tokenVersion : 1,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadJson = JSON.stringify(payload);
  const payloadB64 = toBase64Url(new TextEncoder().encode(payloadJson));
  const key = await importHmacKey();
  const sigBuf = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(payloadB64)
  );
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

/**
 * Verifies an HMAC-SHA256 signed session token and returns the authenticated user payload if valid.
 */
export async function verifySessionToken(token?: string | null): Promise<AuthUser | null> {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  try {
    const key = await importHmacKey();
    const sigBytes = fromBase64Url(sigB64);
    const sigBuffer = sigBytes.buffer.slice(
      sigBytes.byteOffset,
      sigBytes.byteOffset + sigBytes.byteLength
    ) as ArrayBuffer;
    const ok = await globalThis.crypto.subtle.verify(
      'HMAC',
      key,
      sigBuffer,
      new TextEncoder().encode(payloadB64)
    );
    if (!ok) return null;

    const payloadBytes = fromBase64Url(payloadB64);
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as SessionPayload;
    if (!payload || !payload.id || !payload.role || typeof payload.exp !== 'number') {
      return null;
    }
    if (Date.now() > payload.exp) {
      return null;
    }
    if (payload.role !== 'STORE' && payload.role !== 'ADMIN' && payload.role !== 'SUPER_ADMIN') {
      return null;
    }
    if (payload.role === 'STORE' && !payload.storeId) {
      return null;
    }
    if (typeof payload.tokenVersion !== 'number' || payload.tokenVersion < 1) {
      return null;
    }

    return {
      id: payload.id,
      username: payload.username,
      role: payload.role,
      storeId: payload.storeId,
      storeName: payload.storeName,
      tokenVersion: payload.tokenVersion,
    };
  } catch {
    return null;
  }
}
