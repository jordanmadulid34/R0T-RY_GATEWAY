// Vercel Serverless Function for OTP Generation and Email Dispatch (/api/send-otp)

const otpCache: Record<string, { code: string; expiresAt: number; verified: boolean; attempts: number }> = {};

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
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

    const { email, name } = body;
    if (!email || typeof email !== 'string') {
      res.status(400).json({ error: 'Email address is required.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const applicantName = name || cleanEmail.split('@')[0];

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = Date.now() + 10 * 60 * 1000;

    otpCache[cleanEmail] = {
      code,
      expiresAt,
      verified: false,
      attempts: 0,
    };

    const subject = `Rotary Club of Makati — Verification Code: ${code}`;
    const text = `Dear ${applicantName},\n\nYour 6-digit verification code for Rotary Club of Makati Approved Member Sign-Up is:\n\n${code}\n\nThis code is valid for 10 minutes. Please enter this code in the registration modal to verify your email.\n\nYours in Rotary Service,\nRotary Club of Makati, Inc.`;
    const html = `
      <div style="font-family: Arial, 'Helvetica Neue', sans-serif; max-width: 580px; margin: 0 auto; background-color: #f8fafc; padding: 24px; border-radius: 12px; color: #1e293b;">
        <div style="background-color: #002B66; padding: 24px; border-radius: 10px 10px 0 0; text-align: center;">
          <h2 style="color: #F7A81B; margin: 0; font-size: 22px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">ROTARY CLUB OF MAKATI</h2>
          <p style="color: #ffffff; margin: 4px 0 0 0; font-size: 11px; font-weight: bold; letter-spacing: 1.5px; text-transform: uppercase;">Approved Member Sign-Up Verification</p>
        </div>
        <div style="background-color: #ffffff; padding: 28px; border-radius: 0 0 10px 10px; border: 1px solid #e2e8f0; border-top: none;">
          <p style="font-size: 15px; margin-top: 0; color: #1e293b;">Dear <strong>${applicantName}</strong>,</p>
          <p style="font-size: 14px; line-height: 1.6; color: #475569;">
            Please use the following 6-digit One-Time Passcode (OTP) to verify your email and complete your Rotary Club of Makati account registration:
          </p>
          <div style="margin: 28px 0; text-align: center; background-color: #002B66; padding: 20px; border-radius: 12px; border: 2px solid #F7A81B;">
            <span style="font-family: monospace; font-size: 36px; font-weight: bold; letter-spacing: 10px; color: #F7A81B;">${code}</span>
          </div>
          <p style="font-size: 13px; color: #64748b; text-align: center; margin: 0;">
            ⏳ <strong>This code will expire in 10 minutes.</strong> Do not share this code with anyone.
          </p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0;">
            Rotary Club of Makati, Inc. • District 3830 • Manila Peninsula Hotel, Makati City
          </p>
        </div>
      </div>
    `;

    const resendApiKey = process.env.RESEND_API_KEY;
    if (resendApiKey) {
      const fromAddress = process.env.EMAIL_FROM || 'Rotary Club of Makati <onboarding@resend.dev>';
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [cleanEmail],
          subject,
          text,
          html,
        }),
      });
      const data = await response.json().catch(() => ({}));
      res.status(200).json({ success: true, provider: 'Resend', data, code });
      return;
    } else {
      res.status(200).json({ success: true, simulated: true, code });
      return;
    }
  } catch (err: any) {
    res.status(500).json({ error: 'Internal Server Error', message: err?.message });
  }
}
