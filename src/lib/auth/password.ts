import crypto from 'crypto';

/**
 * Hashes a plaintext password using scrypt with a random 16-byte salt.
 * Output format: scrypt:<saltHex>:<derivedKeyHex>
 */
export function hashPassword(password: string): string {
  const clean = String(password || '');
  if (!clean) {
    throw new Error('Password cannot be empty.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(clean, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against a stored scrypt hash using timing-safe comparison.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  try {
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

/**
 * Validates password complexity requirements for admin and store password updates.
 */
export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password must not exceed 128 characters.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number.';
  }
  return null;
}

/**
 * Hashes a plaintext token using SHA-256 (for single-use recovery tokens stored in DB).
 */
export function hashRecoveryToken(rawToken: string): string {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

/**
 * Timing-safe string comparison helper using SHA-256 digests so lengths never leak.
 */
export function timingSafeStringEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const da = crypto.createHash('sha256').update(a).digest();
  const db = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(da, db);
}

/**
 * Resolves bootstrap password from environment variable first, falling back to
 * server-only initial per-account passcodes when seeding a brand-new database.
 * Never imported or exposed in frontend code or API responses.
 */
export function getBootstrapAccountPassword(accountId: string): string {
  const envMap: Record<string, string | undefined> = {
    super_admin: process.env.HARITHA_SUPER_ADMIN_PASSWORD,
    admin: process.env.HARITHA_ADMIN_PASSWORD,
    whitefield: process.env.HARITHA_PASSWORD_WHITEFIELD,
    battarahalli: process.env.HARITHA_PASSWORD_BATTARAHALLI,
    basavanagudi: process.env.HARITHA_PASSWORD_BASAVANAGUDI,
    hoskote: process.env.HARITHA_PASSWORD_HOSKOTE,
    kolar: process.env.HARITHA_PASSWORD_KOLAR,
  };

  const fromEnv = envMap[accountId];
  if (fromEnv && fromEnv.trim().length > 0) {
    return fromEnv.trim();
  }

  // Note: For production cloud deployments, always set HARITHA_*_PASSWORD env vars.
  const bootstrapDefaults: Record<string, string> = {
    super_admin: 'HarithaSuperAdmin#2026',
    admin: 'HarithaAdmin#2026',
    whitefield: 'Haritha@WF2026',
    battarahalli: 'Haritha@BH2026',
    basavanagudi: 'Haritha@BG2026',
    hoskote: 'Haritha@HK2026',
    kolar: 'Haritha@KL2026',
  };

  return bootstrapDefaults[accountId] || `Haritha@${accountId}#2026`;
}
