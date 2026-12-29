import { Router } from 'express';
import {
  demoLoginLimiter,
  emailSendLimiter,
  loginLimiter,
  passwordResetEmailLimiter,
  passwordResetIpLimiter,
  registerLimiter,
} from '../../middlewares/rateLimit.js';
import { requireAuth } from '../../middlewares/requireAuth.js';
import {
  demoLoginController,
  forgotPasswordController,
  loginController,
  logoutController,
  meController,
  refreshController,
  registerController,
  resendVerificationController,
  resetPasswordController,
  verifyEmailController,
} from './auth.controller.js';

export const authRouter = Router();

authRouter.post('/register', registerLimiter, registerController);
authRouter.post('/login', loginLimiter, loginController);
authRouter.post('/demo', demoLoginLimiter, demoLoginController);
authRouter.post('/refresh', refreshController);
authRouter.post('/logout', logoutController);
authRouter.get('/me', requireAuth, meController);
authRouter.post('/verify-email', verifyEmailController);
authRouter.post(
  '/verify-email/resend',
  requireAuth,
  emailSendLimiter,
  resendVerificationController,
);
authRouter.post(
  '/forgot-password',
  passwordResetIpLimiter,
  passwordResetEmailLimiter,
  forgotPasswordController,
);
authRouter.post('/reset-password', resetPasswordController);
