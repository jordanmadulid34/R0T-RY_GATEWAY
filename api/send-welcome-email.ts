// Vercel Serverless Function for Welcome Email Dispatch (/api/send-welcome-email)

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
    if (!email) {
      res.status(400).json({ error: 'Email is required.' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const applicantName = name || 'Rotarian';
    const publicAppUrl = (
      process.env.VITE_APP_URL ||
      process.env.APP_URL ||
      process.env.SITE_URL ||
      'https://ais-pre-26accuhopck7q7zjgj6s4x-283060229304.asia-southeast1.run.app'
    ).replace(/\/+$/, '');

    const subject = `Welcome to Rotary Club of Makati 🎉`;
    const text = `Dear ${applicantName},\n\nWelcome to the Rotary Club of Makati! Your member account registration has been successfully completed.\n\nYou may now sign in to our member portal at ${publicAppUrl} using your email (${cleanEmail}) and password.\n\nYours in Rotary Service,\nRotary Club of Makati, Inc.`;
    const html = `
      <div style="font-family: Arial, 'Helvetica Neue', sans-serif; max-width: 600px; margin: 0 auto; background-color: #f8fafc; padding: 24px; border-radius: 12px; color: #1e293b;">
        <div style="background-color: #002B66; padding: 24px; border-radius: 10px 10px 0 0; text-align: center;">
          <h2 style="color: #F7A81B; margin: 0; font-size: 22px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">ROTARY CLUB OF MAKATI</h2>
          <p style="color: #ffffff; margin: 4px 0 0 0; font-size: 11px; font-weight: bold; letter-spacing: 1.5px; text-transform: uppercase;">Service Above Self • District 3830</p>
        </div>
        <div style="background-color: #ffffff; padding: 28px; border-radius: 0 0 10px 10px; border: 1px solid #e2e8f0; border-top: none;">
          <h3 style="color: #002B66; margin-top: 0; font-size: 18px; border-bottom: 2px solid #F7A81B; padding-bottom: 8px;">WELCOME TO THE ROTARY CLUB OF MAKATI 🎉</h3>
          <p style="font-size: 14px; line-height: 1.65; color: #334155;">Dear <strong>${applicantName}</strong>,</p>
          <p style="font-size: 14px; line-height: 1.65; color: #334155;">Congratulations! Your member account registration for the <strong>Rotary Club of Makati</strong> has been successfully completed!</p>
          <div style="margin: 24px 0; background-color: #f1f5f9; padding: 20px; border-radius: 10px; border: 1px solid #cbd5e1;">
            <h4 style="margin: 0 0 10px 0; color: #002B66; font-size: 14px;">MEMBER PORTAL LOGIN DETAILS</h4>
            <p style="margin: 4px 0; font-size: 13px; color: #475569;">• <strong>Registered Email:</strong> ${cleanEmail}</p>
            <p style="margin: 4px 0; font-size: 13px; color: #475569;">• <strong>Status:</strong> Active Member</p>
            <p style="margin: 4px 0; font-size: 13px; color: #475569;">• <strong>Role:</strong> Rotarian</p>
          </div>
          <div style="margin-top: 28px; text-align: center;">
            <a href="${publicAppUrl}" style="background-color: #F7A81B; color: #002B66; padding: 14px 28px; border-radius: 8px; font-weight: bold; text-decoration: none; display: inline-block; font-size: 14px; text-transform: uppercase;">Sign In to Member Portal</a>
          </div>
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
      res.status(200).json({ success: true, provider: 'Resend', data });
      return;
    } else {
      res.status(200).json({ success: true, simulated: true });
      return;
    }
  } catch (err: any) {
    res.status(500).json({ error: 'Internal Server Error', message: err?.message });
  }
}
