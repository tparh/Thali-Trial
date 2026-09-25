// backend/src/shared/socket/socketAuth.js
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { User } from '../../modules/users/userModel.js';

/**
 * Socket.IO Handshake Authentication Middleware.
 * Verifies JWT token supplied in handshake.auth.token or Authorization header.
 */
export const socketAuthMiddleware = async (socket, next) => {
  try {
    let token = socket.handshake.auth?.token;

    if (!token && socket.handshake.headers?.authorization) {
      const authHeader = socket.handshake.headers.authorization;
      if (authHeader.startsWith('Bearer ')) {
        token = authHeader.split(' ')[1];
      }
    }

    if (!token) {
      return next(new Error('Authentication token missing'));
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const currentUser = await User.findById(decoded.id);

    if (!currentUser) {
      return next(new Error('User not found'));
    }

    if (!currentUser.isActive) {
      return next(new Error('Account deactivated'));
    }

    // Attach user information to socket object
    socket.user = {
      id: currentUser._id.toString(),
      role: currentUser.role,
      email: currentUser.email
    };
    // Join a personal room for user notifications
    socket.join(`user:${socket.user.id}`);

    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return next(new Error('Invalid or expired authentication token'));
    }
    next(err);
  }
};
