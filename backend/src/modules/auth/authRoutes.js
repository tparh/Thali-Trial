import { Router } from 'express';
import { register, login, demoLogin, deleteMe, getMe } from './authController.js';
import { protect } from '../../shared/middleware/authMiddleware.js';
import { loginRateLimiter, registrationRateLimiter } from '../../shared/middleware/rateLimiter.js';

const router = Router();

router.post('/register', registrationRateLimiter, register);
router.post('/login', loginRateLimiter, login);
router.post('/demo-login', demoLogin);
router.get('/me', protect, getMe);
router.delete('/me', protect, deleteMe);

export default router;
