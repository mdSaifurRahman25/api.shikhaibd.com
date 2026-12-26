import { type NextFunction, type Request, type Response, Router } from "express";
import { incrementDistributedRateLimit } from "../../config/redis.js";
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

// Strict per-IP rate limiter for sensitive Auth & OTP endpoints
// (max 15 requests per 15 minutes per IP) to prevent brute-force & email flooding.
const AUTH_RATE_WINDOW_MS = 15 * 60 * 1000;
const AUTH_RATE_MAX_REQUESTS = 15;
const authRateBuckets = new Map<string, { count: number; resetAt: number }>();

const authStrictRateLimiter = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const now = Date.now();
  const forwarded = req.headers["x-forwarded-for"];
  const rawIp = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === "string"
      ? forwarded.split(",")[0]
      : req.ip || req.socket.remoteAddress || "unknown";
  const clientKey = String(rawIp || "unknown").trim();

  const distributed = await incrementDistributedRateLimit(
    `ratelimit:auth:${req.path}:${clientKey}`,
    Math.ceil(AUTH_RATE_WINDOW_MS / 1000)
  );
  if (distributed) {
    if (distributed.count > AUTH_RATE_MAX_REQUESTS) {
      res.setHeader("Retry-After", String(distributed.ttlSeconds));
      return res.status(429).json({
        success: false,
        message: "Too many authentication attempts. Please wait a few minutes and try again.",
      });
    }
    return next();
  }

  if (authRateBuckets.size > 2000) {
    for (const [key, entry] of authRateBuckets.entries()) {
      if (entry.resetAt <= now) authRateBuckets.delete(key);
    }
  }

  const bucketKey = `${req.path}:${clientKey}`;
  const bucket = authRateBuckets.get(bucketKey);
  if (!bucket || bucket.resetAt <= now) {
    authRateBuckets.set(bucketKey, { count: 1, resetAt: now + AUTH_RATE_WINDOW_MS });
    return next();
  }
  if (bucket.count >= AUTH_RATE_MAX_REQUESTS) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader("Retry-After", String(retryAfterSec));
    return res.status(429).json({
      success: false,
      message: "Too many authentication attempts. Please wait a few minutes and try again.",
    });
  }
  bucket.count += 1;
  return next();
};

router.post("/register", authStrictRateLimiter, validateRequest(registerSchema), register);
router.post("/verify-email", authStrictRateLimiter, validateRequest(verifyEmailSchema), verifyEmail);
router.post(
  "/resend-verification",
  authStrictRateLimiter,
  validateRequest(resendVerificationSchema),
  resendVerification
);
router.post("/login", authStrictRateLimiter, validateRequest(loginSchema), login);
router.post("/logout", logout);
router.get("/me", verifyToken, getMe);
router.post("/google", authStrictRateLimiter, validateRequest(googleIdTokenSchema), googleLogin);
router.post("/better-auth/bridge", betterAuthBridge);
router.post(
  "/forgot-password",
  authStrictRateLimiter,
  validateRequest(forgotPasswordSchema),
  forgotPassword
);
router.post(
  "/reset-password",
  authStrictRateLimiter,
  validateRequest(resetPasswordSchema),
  resetPassword
);

export default router;
