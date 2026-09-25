// backend/src/shared/utils/logger.js
import { env } from '../../config/env.js';

const isProd = env.isProduction;

function log(level, message, meta = {}) {
  const base = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...meta
  };
  if (isProd) {
    // JSON line for log aggregation
    console.log(JSON.stringify(base));
  } else {
    // Human‑readable in development
    const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
    console.log(`[${level.toUpperCase()}] ${message}${metaStr}`);
  }
}

export const logger = {
  info: (msg, meta) => log('info', msg, meta),
  error: (msg, meta) => log('error', msg, meta),
  warn: (msg, meta) => log('warn', msg, meta),
  debug: (msg, meta) => log('debug', msg, meta)
};
