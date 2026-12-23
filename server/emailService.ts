import type { Request } from 'express';

export type EmailDeliveryStatus = 'sent' | 'not_configured' | 'failed';

function cleanEnv(value: string | undefined): string {
  return (value || '').trim().replace(/^["']|["']$/g, '').trim();
}

export function isEmailProviderConfigured(): boolean {
  return Boolean(cleanEnv(process.env.RESEND_API_KEY) && cleanEnv(process.env.RESEND_FROM_EMAIL));
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveAppBaseUrl(req?: Request): string {
  const configured = cleanEnv(process.env.APP_URL || process.env.PUBLIC_APP_URL);
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  if (req) {
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = Array.isArray(protoHeader)
      ? protoHeader[0]
      : typeof protoHeader === 'string'
        ? protoHeader.split(',')[0].trim()
        : req.protocol || 'https';
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
    const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
    if (host && /^[a-z0-9.:-]+$/i.test(host)) {
      return `${proto === 'http' ? 'http' : 'https'}://${host}`;
    }
  }
  return 'https://whisper.app';
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string | null;
  tag?: string;
}): Promise<{ status: EmailDeliveryStatus; error?: string }> {
  const apiKey = cleanEnv(process.env.RESEND_API_KEY);
  const fromEmail = cleanEnv(process.env.RESEND_FROM_EMAIL);
  if (!apiKey || !fromEmail) {
    console.info(
      `[email/${params.tag || 'tx'}] Skipped: RESEND_API_KEY or RESEND_FROM_EMAIL is not configured.`
    );
    return {
      status: 'not_configured',
      error: 'Email delivery is not configured on the server yet.',
    };
  }

  const safeReplyTo =
    params.replyTo &&
    params.replyTo.length <= 254 &&
    !/[\r\n]/.test(params.replyTo) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(params.replyTo.trim())
      ? params.replyTo.trim()
      : undefined;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const payload: Record<string, unknown> = {
      from: fromEmail,
      to: [params.to],
      subject: params.subject,
      text: params.text,
      html: params.html,
    };
    if (safeReplyTo) {
      payload.reply_to = safeReplyTo;
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '');
      const concise = bodyText.slice(0, 180).replace(/\s+/g, ' ').trim();
      console.error(`[email/${params.tag || 'tx'}] Provider error (${response.status}): ${concise}`);
      return { status: 'failed', error: `Email provider returned HTTP ${response.status}.` };
    }

    return { status: 'sent' };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Network error';
    console.error(`[email/${params.tag || 'tx'}] Network error: ${reason}`);
    return { status: 'failed', error: reason.slice(0, 180) };
  } finally {
    clearTimeout(timeout);
  }
}

function wrapBrandHtml(title: string, bodyHtml: string, ctaLabel: string, ctaUrl: string, footerNote: string): string {
  return `
  <div style="background:#f6f3fc;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1b1628;">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e7e2f2;border-radius:20px;padding:28px;">
      <div style="font-size:18px;font-weight:800;letter-spacing:-0.02em;color:#7c3aed;margin-bottom:18px;">Whisper</div>
      <h1 style="font-size:20px;font-weight:700;margin:0 0 12px;color:#1b1628;">${escapeHtml(title)}</h1>
      <div style="font-size:14px;line-height:1.6;color:#4a435d;margin-bottom:22px;">${bodyHtml}</div>
      <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#ec4899);color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:14px;">${escapeHtml(ctaLabel)}</a>
      <p style="font-size:12px;color:#746c88;margin:24px 0 0;line-height:1.5;border-top:1px solid #f0ebf8;padding-top:14px;">${escapeHtml(footerNote)}</p>
    </div>
  </div>`;
}

export async function sendVerificationEmail(params: {
  to: string;
  username: string;
  verifyUrl: string;
}): Promise<{ status: EmailDeliveryStatus; error?: string }> {
  const safeName = escapeHtml(params.username);
  return sendTransactionalEmail({
    to: params.to,
    subject: 'Verify your Whisper email',
    tag: 'verify-email',
    text: `Hi @${params.username},\n\nConfirm your email address for Whisper by opening this link (valid for 24 hours):\n${params.verifyUrl}\n\nIf you didn't request this, you can safely ignore this email.`,
    html: wrapBrandHtml(
      'Verify your email',
      `<p style="margin:0 0 10px;">Hi <strong>@${safeName}</strong>,</p><p style="margin:0;">Tap the button below to verify your email address so you can reset your password anytime and get game invites.</p>`,
      'Verify Email',
      params.verifyUrl,
      'This link expires in 24 hours. If you did not sign up for Whisper, you can safely ignore this email.'
    ),
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  username: string;
  resetUrl: string;
}): Promise<{ status: EmailDeliveryStatus; error?: string }> {
  const safeName = escapeHtml(params.username);
  return sendTransactionalEmail({
    to: params.to,
    subject: 'Reset your Whisper password',
    tag: 'reset-password',
    text: `Hi @${params.username},\n\nSomeone requested a password reset for your Whisper account. Use this link within 1 hour:\n${params.resetUrl}\n\nIf this wasn't you, ignore this email and your password stays the same.`,
    html: wrapBrandHtml(
      'Reset your password',
      `<p style="margin:0 0 10px;">Hi <strong>@${safeName}</strong>,</p><p style="margin:0;">Tap below to choose a new password for your Whisper account. This link works once and expires in 1 hour.</p>`,
      'Choose New Password',
      params.resetUrl,
      'If you did not request a password reset, you can safely ignore this email.'
    ),
  });
}

export async function sendCircleInviteEmail(params: {
  to: string;
  inviteeName: string;
  inviterName: string;
  roomName: string;
  joinUrl: string;
  unsubscribeUrl?: string;
}): Promise<{ status: EmailDeliveryStatus; error?: string }> {
  const footer = params.unsubscribeUrl
    ? `You are receiving this because game invite emails are enabled. Unsubscribe: ${params.unsubscribeUrl}`
    : 'You are receiving this because game invite emails are enabled in your Whisper settings.';
  return sendTransactionalEmail({
    to: params.to,
    subject: `${params.inviterName} invited you to Truth or Dare on Whisper`,
    tag: 'circle-invite',
    text: `Hi ${params.inviteeName},\n\n${params.inviterName} invited you to join "${params.roomName}" on Whisper!\nJoin here:\n${params.joinUrl}\n\n${footer}`,
    html: wrapBrandHtml(
      `Join "${params.roomName}"`,
      `<p style="margin:0 0 10px;">Hi <strong>${escapeHtml(params.inviteeName)}</strong>,</p><p style="margin:0;"><strong>${escapeHtml(params.inviterName)}</strong> saved a seat for you in a Truth or Dare room on Whisper.</p>`,
      'Join the Table',
      params.joinUrl,
      footer
    ),
  });
}
