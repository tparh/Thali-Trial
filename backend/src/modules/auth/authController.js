import { registerUser, loginUser, demoLoginUser, deleteUserAccount, blacklistTokenByJTI } from './authService.js';
import { successResponse } from '../../shared/utils/responseEnvelope.js';

export const register = async (req, res, next) => {
  try {
    const { name, email, password, role, phone } = req.body;
    const { user, token } = await registerUser({ name, email, password, role, phone });

    res.status(201).json(
      successResponse({
        data: { user, token },
        message: 'User registered successfully',
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { user, token } = await loginUser({ email, password });

    res.status(200).json(
      successResponse({
        data: { user, token },
        message: 'Logged in successfully',
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const demoLogin = async (req, res, next) => {
  try {
    const { email } = req.body;
    const { user, token } = await demoLoginUser({ email });

    res.status(200).json(
      successResponse({
        data: { user, token },
        message: 'Demo login successful',
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const logout = async (req, res, next) => {
  try {
    // Extract JWT from Authorization header and blacklist its JTI
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const jwt = (await import('jsonwebtoken')).default;
        const decoded = jwt.decode(token);
        if (decoded?.jti && decoded?.exp) {
          const ttlSeconds = Math.max(0, decoded.exp - Math.floor(Date.now() / 1000));
          await blacklistTokenByJTI(decoded.jti, ttlSeconds);
        }
      } catch {
        // Silently ignore decode errors; token will expire naturally
      }
    }
    res.status(200).json(
      successResponse({
        data: { success: true },
        message: 'Logged out successfully',
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const deleteMe = async (req, res, next) => {
  try {
    const { password } = req.body;
    await deleteUserAccount(req.user._id, password);

    // Blacklist the current token so it cannot be reused
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const jwt = (await import('jsonwebtoken')).default;
        const decoded = jwt.decode(token);
        if (decoded?.jti && decoded?.exp) {
          const ttlSeconds = Math.max(0, decoded.exp - Math.floor(Date.now() / 1000));
          await blacklistTokenByJTI(decoded.jti, ttlSeconds);
        }
      } catch {
        // Silently ignore decode errors
      }
    }

    res.status(200).json(
      successResponse({
        data: { success: true },
        message: 'Account deleted successfully',
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const getMe = async (req, res, next) => {
  try {
    res.status(200).json(
      successResponse({
        data: { user: req.user },
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};
