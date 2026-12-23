import { Router } from "express";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { verifyToken } from "../../middlewares/auth.middleware.js";
import {
  forgotPasswordSchema,
  googleIdTokenSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "./auth.validation.js";
import {
  betterAuthBridge,
  forgotPassword,
  getMe,
  googleLogin,
  login,
  logout,
  register,
  resendVerification,
  resetPassword,
  verifyEmail,
} from "./auth.controller.js";

const router = Router();

router.post("/register", validateRequest(registerSchema), register);
router.post("/verify-email", validateRequest(verifyEmailSchema), verifyEmail);
router.post(
  "/resend-verification",
  validateRequest(resendVerificationSchema),
  resendVerification
);
router.post("/login", validateRequest(loginSchema), login);
router.post("/logout", logout);
router.get("/me", verifyToken, getMe);
router.post("/google", validateRequest(googleIdTokenSchema), googleLogin);
router.post("/better-auth/bridge", betterAuthBridge);
router.post(
  "/forgot-password",
  validateRequest(forgotPasswordSchema),
  forgotPassword
);
router.post(
  "/reset-password",
  validateRequest(resetPasswordSchema),
  resetPassword
);

export default router;
