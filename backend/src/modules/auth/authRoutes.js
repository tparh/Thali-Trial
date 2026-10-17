import { Router } from 'express';
import { register, login, demoLogin, deleteMe, getMe } from './authController.js';
import { protect } from '../../shared/middleware/authMiddleware.js';
import { loginRateLimiter, registrationRateLimiter, deleteAccountRateLimiter } from '../../shared/middleware/rateLimiter.js';

const router = Router();

router.post('/register', registrationRateLimiter, register);
router.post('/login', loginRateLimiter, login);
router.post('/demo-login', loginRateLimiter, demoLogin);
router.get('/me', protect, getMe);
router.delete('/me', protect, deleteAccountRateLimiter, deleteMe);

export default router;
