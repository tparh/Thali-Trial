import crypto from 'crypto';

export const requestIdMiddleware = (req, res, next) => {
  // Read incoming x-request-id header or generate a new unique correlation ID
  const requestId = req.headers['x-request-id'] || `req_${crypto.randomBytes(8).toString('hex')}`;
  
  req.id = requestId;
  res.setHeader('X-Request-ID', requestId);
  
  next();
};
