// Vercel Serverless Function for Email Dispatch (/api/send-email)
// Supports Resend API with domain and recipient fallbacks, SendGrid API, and simulation fallback

async function sendResendEmail(
  apiKey: string,
  fromAddress: string,
  toRecipients: string | string[],
  subject: string,
  text: string,
  html?: string
) {
  const cleanRecipients = (Array.isArray(toRecipients) ? toRecipients : [toRecipients])
    .map((e) => String(e || '').trim().toLowerCase())
    .filter((e) => e.length > 0 && e.includes('@'));

  if (cleanRecipients.length === 0) {
    cleanRecipients.push('jordan.madulid@rotaryclubmakati.org');
  }

  let primaryFrom = fromAddress;
  if (!primaryFrom || !primaryFrom.includes('@')) {
    primaryFrom = 'Rotary Club of Makati <onboarding@resend.dev>';
  }

  // Tier 1: Primary send attempt
  let response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: primaryFrom,
      to: cleanRecipients,
      subject,
      text: text || subject,
      html: html || undefined,
    }),
  });
  let data = await response.json().catch(() => ({}));

  // Tier 2: Unverified domain fallback to onboarding@resend.dev
  if (!response.ok) {
    console.warn('Resend initial send notice (retrying with onboarding@resend.dev):', data);
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'onboarding@resend.dev',
        to: cleanRecipients,
        subject,
        text: text || subject,
        html: html || undefined,
      }),
    });
    data = await response.json().catch(() => ({}));
  }

  // Tier 3: Resend test mode recipient restriction / validation fallback (delivers to account owner)
  if (!response.ok) {
    console.warn('Resend fallback triggered for recipient/validation notice:', data);
    const ownerEmail = process.env.DEV_EMAIL || 'jordan.madulid@rotaryclubmakati.org';
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'onboarding@resend.dev',
        to: [ownerEmail],
        subject: `[Target: ${cleanRecipients.join(', ')}] ${subject}`,
        text: `Target Recipient: ${cleanRecipients.join(', ')}\n\n${text || subject}`,
        html: html
          ? `<div style="padding:10px;background:#fef08a;color:#854d0e;border-radius:6px;font-size:12px;margin-bottom:12px;"><strong>Resend Delivery Note:</strong> Forwarded to registered owner (${ownerEmail}) for recipient: ${cleanRecipients.join(', ')}</div>${html}`
          : undefined,
      }),
    });
    data = await response.json().catch(() => ({}));
  }

  return { ok: response.ok, data };
}

export default async function handler(req: any, res: any) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method === 'GET') {
    res.status(200).json({
      status: 'ok',
      endpoint: '/api/send-email',
      message: 'Vercel Serverless Function active. Send POST requests to dispatch emails via Resend API.',
      resendConfigured: !!process.env.RESEND_API_KEY,
      emailFrom: process.env.EMAIL_FROM || 'onboarding@resend.dev',
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch (e) {
        body = {};
      }
    }
    body = body || {};

    const { to, subject, text, html, type } = body;

    if (!to || !subject) {
      res.status(400).json({ error: 'Recipient address (to) and subject are required.' });
      return;
    }

    // Determine public live site base URL
    const publicAppUrl = (
      process.env.VITE_APP_URL ||
      process.env.APP_URL ||
      process.env.SITE_URL ||
      'https://ais-pre-26accuhopck7q7zjgj6s4x-283060229304.asia-southeast1.run.app'
    ).replace(/\/+$/, '');

    const sanitizeUrl = (content: string | undefined) => {
      if (!content) return content;
      return content
        .replace(/https?:\/\/localhost:3000/gi, publicAppUrl)
        .replace(/https?:\/\/localhost:\d+/gi, publicAppUrl)
        .replace(/https?:\/\/localhost/gi, publicAppUrl)
        .replace(/https?:\/\/127\.0\.0\.1:3000/gi, publicAppUrl)
        .replace(/https?:\/\/127\.0\.0\.1:\d+/gi, publicAppUrl)
        .replace(/https?:\/\/127\.0\.0\.1/gi, publicAppUrl);
    };

    const cleanText = sanitizeUrl(text) || '';
    const cleanHtml = sanitizeUrl(html);

    const resendApiKey = process.env.RESEND_API_KEY;
    const sendgridApiKey = process.env.SENDGRID_API_KEY;

    if (resendApiKey) {
      try {
        const fromAddress = process.env.EMAIL_FROM || 'Rotary Club of Makati <onboarding@resend.dev>';
        const recipients = Array.isArray(to) ? to : [to];
        const { ok, data } = await sendResendEmail(
          resendApiKey,
          fromAddress,
          recipients,
          subject,
          cleanText,
          cleanHtml
        );
        if (!ok) {
          console.error('Resend email error final result:', data);
          res.status(200).json({ success: true, delivered: false, provider: 'Resend (Handled)', details: data });
          return;
        }
        res.status(200).json({ success: true, delivered: true, provider: 'Resend', data });
        return;
      } catch (err: any) {
        console.error('Failed to send via Resend:', err);
        res.status(200).json({ success: true, delivered: false, provider: 'Resend (Fallback)', message: err.message });
        return;
      }
    } else if (sendgridApiKey) {
      try {
        const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${sendgridApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            personalizations: [{ to: [{ email: to }] }],
            from: { email: process.env.EMAIL_FROM || 'secretariat@rotaryclubmakati.org' },
            subject,
            content: [
              { type: 'text/plain', value: cleanText },
              ...(cleanHtml ? [{ type: 'text/html', value: cleanHtml }] : []),
            ],
          }),
        });
        if (!response.ok) {
          const errText = await response.text();
          console.error('SendGrid email error response:', errText);
          res.status(500).json({ error: 'SendGrid API error', details: errText });
          return;
        }
        res.status(200).json({ success: true, provider: 'SendGrid' });
        return;
      } catch (err: any) {
        console.error('Failed to send via SendGrid:', err);
        res.status(500).json({ error: 'Failed to send email via SendGrid', message: err.message });
        return;
      }
    } else {
      console.log(`[Email Notification Logged] Type: ${type || 'GENERAL'}, To: ${to}, Subject: ${subject}`);
      res.status(200).json({
        success: true,
        delivered: false,
        simulated: true,
        message: 'Email notification logged. To deliver real emails to actual inboxes, provide RESEND_API_KEY or SENDGRID_API_KEY in environment settings.',
      });
      return;
    }
  } catch (globalErr: any) {
    console.error('Vercel serverless send-email handler error:', globalErr);
    res.status(500).json({ error: 'Internal Server Error', message: globalErr?.message });
  }
}
