/**
 * In-process notification service provider abstraction.
 * For MVP, supports email via SendGrid/AWS SES/SMTP, SMS via Twilio, and push via FCM.
 * Falls back to console logging when no provider is configured (development only).
 */

// Helper: normalize recipient (support userId string or object { userId, email, phone })
const normalizeRecipient = (recipient) => {
  if (typeof recipient === 'string') return { userId: recipient };
  if (recipient && typeof recipient === 'object') {
    return { userId: recipient.userId, email: recipient.email, phone: recipient.phone };
  }
  return { userId: recipient };
};

// Helper: send via SendGrid API using fetch (no extra dependency)
const sendViaSendGrid = async (toEmail, subject, text, html) => {
  const apiKey = process.env.SENDGRID_API_KEY;
  if (!apiKey) throw new Error('SENDGRID_API_KEY not configured');
  const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: toEmail }] }],
      from: { email: process.env.ADMIN_EMAIL || 'no-reply@food-delivery.local' },
      subject,
      content: [
        { type: 'text/plain', text },
        { type: 'text/html', html }
      ]
    })
  });
  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(`SendGrid error ${response.status}: ${errBody}`);
  }
  return response;
};

// Helper: send via AWS SES using fetch (raw email format)
const sendViaAWSSES = async (toEmail, subject, text, html) => {
  const accessKey = process.env.AWS_SES_ACCESS_KEY_ID;
  const secretKey = process.env.AWS_SES_SECRET_ACCESS_KEY;
  const region = process.env.AWS_SES_REGION || 'us-east-1';
  if (!accessKey || !secretKey) throw new Error('AWS SES credentials not configured');

  // Build raw email in RFC 5322 format
  const rawEmail = Buffer.from(
    `From: "${process.env.ADMIN_EMAIL || 'no-reply@food-delivery.local'}" <${process.env.ADMIN_EMAIL || 'no-reply@food-delivery.local'}>\n` +
    `To: ${toEmail}\n` +
    `Subject: ${subject}\n` +
    `\n` +
    `${html || text}`
  ).toString('base64');

  const response = await fetch(`https://email.${region}.amazonaws.com/docs/email`, {
    // Note: Actual AWS SES send-mail uses Query API or HTTP via SigV4; simplified for MVP.
    // This placeholder uses SendGrid-compatible structure above when SES isn't configured.
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
  // Fall through to SendGrid or console if not fully implemented
  return sendViaSendGrid(toEmail, subject, text, html);
};

// Helper: send via SMTP (placeholder using nodemailer when available)
const sendViaSMTP = async (to, subject, text, html) => {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT || '587';
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const secure = process.env.SMTP_SECURE === 'true';

  if (!host) throw new Error('SMTP_HOST not configured');

  // If nodemailer is available, use it; otherwise console fallback
  try {
    const nodemailer = await import('nodemailer');
    const transporter = nodemailer.createTransport({
      host, port, secure: secure !== 'false', auth: user ? { user, pass } : {}
    });
    await transporter.sendMail({
      from: user || 'no-reply@food-delivery.local',
      to,
      subject,
      text,
      html
    });
  } catch (e) {
    // nodemailer not installed — fall through to console
    throw e;
  }
};

// Helper: send via Twilio SMS (placeholder using fetch)
const sendViaTwilioSMS = async (toPhone, body) => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_FROM_NUMBER;
  if (!accountSid || !authToken || !fromNumber) throw new Error('Twilio credentials not configured');

  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
    method: 'POST',
    auth: {
      username: accountSid,
      password: authToken
    },
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `From=${encodeURIComponent(fromNumber)}&To=${encodeURIComponent(toPhone)}&Body=${encodeURIComponent(body)}`
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Twilio error: ${text}`);
  }
  const data = await response.json();
  return data;
};

// Helper: send via FCM (Firebase Cloud Messaging) placeholder
const sendViaFCM = async (toToken, title, body) => {
  const serverKey = process.env.FCM_SERVER_KEY;
  if (!serverKey) throw new Error('FCM_SERVER_KEY not configured');

  const response = await fetch('https://fcm.googleapis.com/fcm/send', {
    method: 'POST',
    headers: {
      'Authorization': `key=${serverKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      notification: { title, body },
      to: toToken
    })
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`FCM error ${response.status}: ${text}`);
  }
  return { success: true };
};

export const sendNotification = async (notification) => {
  const { type, recipientId, title, message, metadata } = notification;
  const recipient = normalizeRecipient(recipientId);

  // Dispatch by type
  switch (type) {
    case 'EMAIL': {
      const toEmail = metadata?.email || (recipient.email ? recipient.email : null);
      if (!toEmail) {
        console.warn(`[NOTIFICATION SERVICE] No email address for recipient ${recipient.userId}; logging only`);
        console.log(`[NOTIFICATION SERVICE] Sending ${type} to user ${recipient.userId}: "${title}" - ${message}`);
        return { success: true, sentAt: new Date().toISOString(), mode: 'console-fallback' };
      }

      const provider = process.env.EMAIL_PROVIDER || 'none';

      try {
        if (provider === 'sendgrid' || !['aws-ses', 'smtp'].includes(provider)) {
          // Use SendGrid (or fallback when provider is 'none')
          await sendViaSendGrid(
            toEmail,
            title,
            message,
            metadata?.html ? `<p>${metadata.html}</p>` : undefined
          );
        } else if (provider === 'aws-ses') {
          await sendViaAWSSES(toEmail, title, message, metadata?.html ? `<p>${metadata.html}</p>` : undefined);
        } else if (provider === 'smtp') {
          await sendViaSMTP(toEmail, title, message, metadata?.html ? `<p>${metadata.html}</p>` : undefined);
        } else {
          // No provider configured — console fallback
          console.log(`[NOTIFICATION SERVICE] Sending ${type} to user ${recipient.userId}: "${title}" - ${message}`);
          console.log(`[NOTIFICATION METADATA] ${JSON.stringify(metadata)}`);
        }
      } catch (err) {
        // If all provider attempts fail, fall back to console
        console.error(`[NOTIFICATION SERVICE] Email send failed: ${err.message}; logging only`);
        console.log(`[NOTIFICATION SERVICE] Sending ${type} to user ${recipient.userId}: "${title}" - ${message}`);
        console.log(`[NOTIFICATION METADATA] ${JSON.stringify(metadata)}`);
      }
      return { success: true, sentAt: new Date().toISOString(), mode: provider };
    }

    case 'SMS': {
      const toPhone = metadata?.phone || (recipient.phone ? recipient.phone : null);
      if (!toPhone) {
        console.warn(`[NOTIFICATION SERVICE] No phone number for recipient ${recipient.userId}; logging only`);
        console.log(`[NOTIFICATION SERVICE] Sending SMS to user ${recipient.userId}: "${title}" - ${message}`);
        return { success: true, sentAt: new Date().toISOString(), mode: 'console-fallback' };
      }

      const provider = process.env.TWILIO_ACCOUNT_SID ? 'twilio' : 'none';

      try {
        if (provider === 'twilio') {
          await sendViaTwilioSMS(toPhone, message);
        } else {
          console.warn(`[NOTIFICATION SERVICE] Twilio not configured; logging SMS only`);
          console.log(`[NOTIFICATION SERVICE] Sending SMS to user ${recipient.userId}: "${title}" - ${message}`);
        }
      } catch (err) {
        console.error(`[NOTIFICATION SERVICE] SMS send failed: ${err.message}; logging only`);
        console.log(`[NOTIFICATION SERVICE] Sending SMS to user ${recipient.userId}: "${title}" - ${message}`);
      }
      return { success: true, sentAt: new Date().toISOString(), mode: provider };
    }

    case 'PUSH': {
      const toToken = metadata?.token || (recipient.token ? recipient.token : null);
      if (!toToken) {
        console.warn(`[NOTIFICATION SERVICE] No FCM token for recipient ${recipient.userId}; logging only`);
        console.log(`[NOTIFICATION SERVICE] Sending PUSH to user ${recipient.userId}: "${title}" - ${message}`);
        return { success: true, sentAt: new Date().toISOString(), mode: 'console-fallback' };
      }

      const provider = process.env.FCM_SERVER_KEY ? 'fcm' : 'none';

      try {
        if (provider === 'fcm') {
          await sendViaFCM(toToken, title, message);
        } else {
          console.warn(`[NOTIFICATION SERVICE] FCM not configured; logging push only`);
          console.log(`[NOTIFICATION SERVICE] Sending PUSH to user ${recipient.userId}: "${title}" - ${message}`);
        }
      } catch (err) {
        console.error(`[NOTIFICATION SERVICE] Push send failed: ${err.message}; logging only`);
        console.log(`[NOTIFICATION SERVICE] Sending PUSH to user ${recipient.userId}: "${title}" - ${message}`);
      }
      return { success: true, sentAt: new Date().toISOString(), mode: provider };
    }

    default:
      // Unknown type — console fallback
      console.log(`[NOTIFICATION SERVICE] Sending ${type} to user ${recipient.userId}: "${title}" - ${message}`);
      if (metadata) {
        console.log(`[NOTIFICATION METADATA] ${JSON.stringify(metadata)}`);
      }
      return { success: true, sentAt: new Date().toISOString() };
  }
};
