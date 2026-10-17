import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { requestIdMiddleware } from './shared/middleware/requestIdMiddleware.js';
import { requestLogger } from './shared/middleware/requestLogger.js';
import { globalErrorHandler } from './shared/middleware/errorHandler.js';
import { AppError } from './shared/errors/AppError.js';
import healthRoutes from './modules/health/healthRoutes.js';
import authRoutes from './modules/auth/authRoutes.js';
import restaurantRoutes from './modules/restaurants/restaurantRoutes.js';
import menuRoutes from './modules/menus/menuRoutes.js';
import menuPublicRoutes from './modules/menus/publicRoutes.js';
import orderRoutes from './modules/orders/orderRoutes.js';
import paymentRoutes from './modules/payments/paymentRoutes.js';
import deliveryRoutes from './modules/delivery/deliveryRoutes.js';
import notificationRoutes from './modules/notifications/notificationRoutes.js';
import searchRoutes from './modules/search/searchRoutes.js';
import metricsRoutes from './modules/metrics/metricsRoutes.js';


const app = express();

// API version negotiation (P3-3): parse Accept header like
// `application/vnd.thalitrail.v2+json; q=0.9` to infer the requested API version.
// Supports the current v1 API and prepares the header for future major versions.
const parseApiVersion = (acceptHeader) => {
  if (!acceptHeader) return null;
  // Prefer the most specific versioned media type in the Accept header
  const match = acceptHeader.match(/application\/vnd\.thalitrail\.(v\d+)/i);
  return match ? match[1].toLowerCase() : null;
};

app.use((req, res, next) => {
  const requestedVersion = parseApiVersion(req.get('Accept'));
  if (requestedVersion) {
    res.set('X-API-Version', requestedVersion);
    if (requestedVersion === 'v1') {
      // v1 is fully supported — allow it through
      return next();
    }
    // Any other requested version is not yet supported
    return res.status(400).json({
      success: false,
      data: null,
      message: `API version '${requestedVersion}' is not supported. This server only supports v1 (available under /api/v1).`,
      details: { requestedVersion, supportedVersion: 'v1' },
      requestId: req.id
    });
  }
  next();
});

// 1. Core Security & Request Parsing Middlewares

// Security headers – placed early before other middleware
app.use(helmet({
  // Disable CSP to avoid breaking existing frontend; can be tightened later
  contentSecurityPolicy: false
}));

app.use(cors({
  origin: env.corsOrigin,
  credentials: true
}));

// Request payload limits – 1 MB for JSON, URL‑encoded, raw, and text bodies.
// For multipart/form-data (file uploads), individual route handlers MUST use
// multer (or similar) with explicit `limits: { fileSize: ..., files: ... }`
// to prevent DoS via large payloads. No global multipart parser is registered.
app.use(express.json({
  limit: '1mb',
  verify: (req, res, buf) => {
    // Store the raw JSON body buffer for HMAC webhook signature verification.
    // This guarantees that the signature computed by the payment provider
    // matches exactly what the provider originally signed (raw bytes), rather
    // than a possibly different re-serialization of the parsed object.
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ limit: '1mb', extended: true }));
app.use(express.raw({ limit: '1mb' }));
app.use(express.text({ limit: '1mb' }));



// 2. Correlation ID & Request Logging Middlewares
app.use(requestIdMiddleware);
app.use(requestLogger);

// 3. Mount Infrastructure & Domain Routes
app.use('/', healthRoutes);
app.use('/api/v1', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/restaurants', restaurantRoutes);
app.use('/api/v1/menus', menuRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/payments', paymentRoutes);
app.use('/api/v1/delivery', deliveryRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/search', searchRoutes);
app.use('/api/v1', menuPublicRoutes);
app.use('/metrics', metricsRoutes);
app.use('/api/v1/metrics', metricsRoutes);

// 4. Handle 404 Unmatched Endpoints
app.use('*', (req, res, next) => {
  next(new AppError(`Endpoint '${req.originalUrl}' not found on this server.`, 404, 'RESOURCE_NOT_FOUND'));
});

// 5. Global Error Handling Middleware
app.use(globalErrorHandler);

export default app;
