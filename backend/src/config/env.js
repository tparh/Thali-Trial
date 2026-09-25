import dotenv from 'dotenv';
import path from 'path';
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

const rawMongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/food_delivery_db';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),
  mongoUri: sanitizeMongoUri(rawMongoUri),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'fallback_jwt_secret_dev_key_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  isProduction: process.env.NODE_ENV === 'production',
  isDevelopment: process.env.NODE_ENV === 'development'
};
