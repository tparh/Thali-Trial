import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { AppError } from '../errors/AppError.js';
import { User } from '../../modules/users/userModel.js';
import { isTokenBlacklisted } from '../../shared/services/cacheService.js';

/**
 * Protect middleware: Verifies JWT token, checks blacklist, and attaches current user to req.user
 */
export const protect = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return next(new AppError('Authentication token missing. Please log in.', 401, 'UNAUTHORIZED'));
    }

    // Verify token signature (includes jti claim)
    const decoded = jwt.verify(token, env.jwtSecret);

    // Check if token is blacklisted (e.g., after logout, password change, or account deletion)
    const isBlacklisted = await isTokenBlacklisted(decoded.jti);
    if (isBlacklisted) {
      return next(new AppError('This token has been revoked. Please log in again.', 401, 'REVOKED_TOKEN'));
    }

    // Check if user still exists
    const currentUser = await User.findById(decoded.id);

    if (!currentUser) {
      return next(new AppError('The user belonging to this token no longer exists.', 401, 'USER_NOT_FOUND'));
    }

    if (!currentUser.isActive) {
      return next(new AppError('Your account has been deactivated. Please contact support.', 403, 'ACCOUNT_DEACTIVATED'));
    }

    // Attach user to request object
    req.user = currentUser;
    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError') {
      return next(new AppError('Invalid authentication token.', 401, 'INVALID_TOKEN'));
    }
    if (err.name === 'TokenExpiredError') {
      return next(new AppError('Authentication token has expired. Please log in again.', 401, 'TOKEN_EXPIRED'));
    }
    next(err);
  }
};

/**
 * RestrictTo middleware: Enforces Role-Based Access Control (RBAC)
 */
export const restrictTo = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `User role '${req.user ? req.user.role : 'GUEST'}' is not authorized to perform this action. Required: ${allowedRoles.join(', ')}`,
          403,
          'FORBIDDEN'
        )
      );
    }
    next();
  };
};
