import { NextRequest, NextResponse } from 'next/server';
import {
  checkAuthRateLimit,
  clearAuthRateLimit,
  getAdminRecoveryAvailability,
  issueAdminRecoveryToken,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip') || 'local';
}

async function sendRecoveryEmail(email: string, rawToken: string, origin: string): Promise<boolean> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.HARITHA_RECOVERY_FROM_EMAIL?.trim() || 'onboarding@resend.dev';
  const webhookUrl = process.env.HARITHA_RECOVERY_WEBHOOK_URL?.trim();
  const resetUrl = `${origin}/login?recoveryToken=${encodeURIComponent(rawToken)}`;

  if (resendKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [email],
        subject: 'Haritha Enterprises — Admin Password Recovery',
        text: `A single-use administrator password recovery was requested.\n\nUse this link within 15 minutes:\n${resetUrl}\n\nRecovery Token: ${rawToken}\n\nIf you did not request this, ignore this email.`,
      }),
    });
    return res.ok;
  }

  if (webhookUrl) {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: email,
        subject: 'Haritha Enterprises — Admin Password Recovery',
        token: rawToken,
        resetUrl,
      }),
    });
    return res.ok;
  }

  return false;
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const ipLimit = await checkAuthRateLimit(`recovery-req-ip:${clientIp}`, 10, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: `Too many recovery attempts. Try again in ${ipLimit.retryAfterSeconds} seconds.` },
        { status: 429, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const body = await req.json();

    // Reject arbitrary accountId, userId, or role injection
    if (body?.accountId !== undefined || body?.userId !== undefined || body?.role !== undefined) {
      return NextResponse.json(
        { error: 'Forbidden: Arbitrary account identifiers or roles are not allowed in recovery.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const portal: 'ADMIN' | 'SUPER_ADMIN' = body?.portal === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN';

    const availability = await getAdminRecoveryAvailability(portal);
    if (!availability.configured) {
      return NextResponse.json(
        {
          error:
            portal === 'SUPER_ADMIN'
              ? 'Super Admin recovery is not configured on this server. Set HARITHA_SUPER_ADMIN_RECOVERY_EMAIL and HARITHA_SUPER_ADMIN_RECOVERY_KEY (or configure Recovery Email & Key inside Super Admin Settings).'
              : 'Admin recovery is not configured on this server. Configure HARITHA_ADMIN_RECOVERY_EMAIL and HARITHA_ADMIN_RECOVERY_KEY (or set Recovery Email & Key inside Admin Settings).',
          notConfigured: true,
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const recoveryIdentity =
      typeof body?.recoveryIdentity === 'string'
        ? body.recoveryIdentity.trim()
        : typeof body?.recoveryEmail === 'string'
          ? body.recoveryEmail.trim()
          : '';
    const recoverySecret = typeof body?.recoverySecret === 'string' ? body.recoverySecret : '';

    if (!recoveryIdentity) {
      return NextResponse.json(
        { error: 'Configured admin recovery email is required.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const identityRateKey = `recovery-req-id:${recoveryIdentity.toLowerCase()}`;
    const idLimit = await checkAuthRateLimit(identityRateKey, 5, 15 * 60 * 1000);
    if (!idLimit.allowed) {
      return NextResponse.json(
        { error: `Too many recovery attempts. Try again in ${idLimit.retryAfterSeconds} seconds.` },
        { status: 429, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const result = await issueAdminRecoveryToken({ recoveryIdentity, recoverySecret, targetRole: portal });

    if (result.verified && result.mode === 'EMAIL' && result.rawToken && result.recoveryEmail) {
      const origin = req.nextUrl.origin;
      await sendRecoveryEmail(result.recoveryEmail, result.rawToken, origin);
      await clearAuthRateLimit(identityRateKey);
      return NextResponse.json(
        {
          success: true,
          mode: 'EMAIL',
          message: 'If the recovery identity matches a verified administrator account, a single-use recovery link has been sent.',
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (result.verified && result.mode === 'RECOVERY_KEY' && result.rawToken) {
      await clearAuthRateLimit(identityRateKey);
      return NextResponse.json(
        {
          success: true,
          mode: 'RECOVERY_KEY',
          recoveryToken: result.rawToken,
          expiresInMinutes: 15,
          message: 'Ownership verified. Enter your new administrator password to complete recovery.',
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // If email delivery is configured globally and user didn't supply a secret, respond uniformly without enumeration
    if (availability.emailDeliveryConfigured && !recoverySecret) {
      return NextResponse.json(
        {
          success: true,
          mode: 'EMAIL',
          message: 'If the recovery identity matches a verified administrator account, a single-use recovery link has been sent.',
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      { error: 'Recovery verification failed. Check your configured recovery email and recovery key.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to process recovery request.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
