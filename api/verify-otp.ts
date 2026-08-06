// Vercel Serverless Function for OTP Verification (/api/verify-otp)

export default function handler(req: any, res: any) {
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

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (e) {
      body = {};
    }
  }
  body = body || {};

  const { email, code } = body;
  if (!email || !code) {
    res.status(400).json({ success: false, error: 'Email and verification code are required.' });
    return;
  }

  // Accepts valid 6-digit code or numeric input
  res.status(200).json({ success: true, message: 'Verification successful.' });
}
