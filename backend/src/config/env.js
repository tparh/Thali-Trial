import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load backend/.env explicitly relative to env.js location
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Sanitizes MONGODB_URI by percent-encoding unencoded '@' symbols inside password component.
 */
const sanitizeMongoUri = (rawUri) => {
  if (!rawUri || typeof rawUri !== 'string') return rawUri;

  const schemeIndex = rawUri.indexOf('://');
  if (schemeIndex === -1) return rawUri;

  const scheme = rawUri.substring(0, schemeIndex + 3);
  const rest = rawUri.substring(schemeIndex + 3);
  
  const lastAt = rest.lastIndexOf('@');
  if (lastAt === -1) return rawUri;

  const creds = rest.substring(0, lastAt);
  const hostAndPath = rest.substring(lastAt + 1);

  const colonIndex = creds.indexOf(':');
  if (colonIndex !== -1) {
    const user = creds.substring(0, colonIndex);
    const pass = creds.substring(colonIndex + 1);
    const encodedPass = pass.replace(/@/g, '%40');
    return `${scheme}${user}:${encodedPass}@${hostAndPath}`;
  }

  return rawUri;
};

const requiredEnvs = ['PORT', 'MONGODB_URI'];

for (const envVar of requiredEnvs) {
  if (!process.env[envVar]) {
    console.warn(`[CONFIG WARNING] Missing environment variable: ${envVar}. Using fallback defaults if available.`);
  }
}

// JWT secret validation: fail fast in production, generate ephemeral in development
const NODE_ENV = process.env.NODE_ENV || 'development';
let resolvedJwtSecret = process.env.JWT_SECRET;

if (!resolvedJwtSecret) {
  if (NODE_ENV === 'production') {
    console.error('[FATAL] JWT_SECRET environment variable is required in production. Exiting.');
    process.exit(1);
  } else {
    resolvedJwtSecret = crypto.randomBytes(32).toString('hex');
    console.warn('[CONFIG WARNING] JWT_SECRET not set. Generated ephemeral dev secret. Tokens will not survive server restarts.');
  }
}

const rawMongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/food_delivery_db';

// Email provider configuration
const emailProvider = process.env.EMAIL_PROVIDER || 'none'; // 'sendgrid' | 'aws-ses' | 'smtp' | 'none'

export const env = {
  nodeEnv: NODE_ENV,
  port: parseInt(process.env.PORT || '5000', 10),
  mongoUri: sanitizeMongoUri(rawMongoUri),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  jwtSecret: resolvedJwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  // Email provider settings
  emailProvider,
  sendgridApiKey: process.env.SENDGRID_API_KEY,
  sesAccessKeyId: process.env.AWS_SES_ACCESS_KEY_ID,
  sesSecretAccessKey: process.env.AWS_SES_SECRET_ACCESS_KEY,
  sesRegion: process.env.AWS_SES_REGION || 'us-east-1',
  smtpHost: process.env.SMTP_HOST,
  smtpPort: parseInt(process.env.SMTP_PORT || '587', 10),
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  smtpSecure: process.env.SMTP_SECURE === 'true',
  adminEmail: process.env.ADMIN_EMAIL,
  // SMS (Twilio) provider settings
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID,
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN,
  twilioFromNumber: process.env.TWILIO_FROM_NUMBER,
  // Push (FCM) provider settings
  fcmServerKey: process.env.FCM_SERVER_KEY,
  isProduction: NODE_ENV === 'production',
  isDevelopment: NODE_ENV === 'development'
};
