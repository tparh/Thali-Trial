import jwt from 'jsonwebtoken';
import { User } from '../users/userModel.js';
import { env } from '../../config/env.js';
import { AppError } from '../../shared/errors/AppError.js';
import crypto from 'crypto';
import { blacklistToken, isTokenBlacklisted } from '../../shared/services/cacheService.js';

const generateToken = (userId, role) => {
  const jti = crypto.randomUUID();
  return jwt.sign({ id: userId, role, jti }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn
  });
};

export const registerUser = async ({ name, email, password, role = 'CUSTOMER', phone }) => {
  // Prevent public registration as ADMIN
  if (role === 'ADMIN') {
    throw new AppError('Public registration as ADMIN is prohibited.', 403, 'FORBIDDEN_ROLE');
  }

  // Check if user already exists
  const existingUser = await User.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    throw new AppError(`User with email '${email}' already exists. Please log in.`, 409, 'EMAIL_ALREADY_EXISTS');
  }

  const newUser = await User.create({
    name,
    email,
    password,
    role,
    phone
  });

  const token = generateToken(newUser._id, newUser.role);

  // Omit password from returned user object
  const userObj = newUser.toObject();
  delete userObj.password;

  return { user: userObj, token };
};

export const loginUser = async ({ email, password }) => {
  if (!email || !password) {
    throw new AppError('Please provide both email and password.', 400, 'MISSING_CREDENTIALS');
  }

  // Fetch user including the hidden password field
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new AppError('Your account has been deactivated.', 403, 'ACCOUNT_DEACTIVATED');
  }

  const token = generateToken(user._id, user.role);

  const userObj = user.toObject();
  delete userObj.password;

  return { user: userObj, token };
};

export const demoLoginUser = async ({ email }) => {
  if (env.isProduction) {
    throw new AppError('Demo authentication is strictly prohibited in production environment.', 403, 'DEMO_AUTH_DISABLED');
  }

  const ALLOWED_DEMO_EMAILS = [
    'customer.demo@thalitrail.test',
    'owner.demo@thalitrail.test',
    'driver.demo@thalitrail.test',
    'admin.demo@thalitrail.test'
  ];

  const normalizedEmail = (email || '').toLowerCase().trim();
  if (!ALLOWED_DEMO_EMAILS.includes(normalizedEmail)) {
    throw new AppError('Unauthorized demo email address.', 403, 'INVALID_DEMO_EMAIL');
  }

  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw new AppError('Demo account not found in database. Please run seed script.', 404, 'DEMO_USER_NOT_FOUND');
  }

  const token = generateToken(user._id, user.role);
  const userObj = user.toObject();
  delete userObj.password;

  return { user: userObj, token };
};

export const deleteUserAccount = async (userId, password) => {
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw new AppError('User account not found', 404, 'USER_NOT_FOUND');
  }
  if (!password || !(await user.comparePassword(password))) {
    throw new AppError('Incorrect password. Confirmation failed.', 401, 'INVALID_PASSWORD');
  }
  await User.findByIdAndDelete(userId);
  return true;
};

/**
 * Blacklist a token JTI with TTL based on token's remaining lifetime.
 * Called on logout, password change, or account deletion.
 * @param {string} jti - JWT ID claim
 * @param {number} ttlSeconds - Time-to-live in seconds (token expiry - now)
 */
export const blacklistTokenByJTI = async (jti, ttlSeconds) => {
  if (ttlSeconds > 0) {
    await blacklistToken(jti, ttlSeconds);
  }
};

export { isTokenBlacklisted };
