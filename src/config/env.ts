import "dotenv/config";

const parseCsv = (value: string | undefined, fallback: string[]): string[] => {
  if (!value) return fallback;
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

export const env = {
  NODE_ENV: process.env.NODE_ENV || "development",
  IS_PROD: process.env.NODE_ENV === "production",
  PORT: Number(process.env.PORT) || 5000,
  MONGO_URI: process.env.MONGO_URI || "",
  MONGO_DB_NAME: process.env.MONGO_DB_NAME || "shikhaibd_app",
  MONGO_MAX_POOL_SIZE: Number(process.env.MONGO_MAX_POOL_SIZE) || 50,

  // Redis Caching & Distributed Rate Limiting (Optional — graceful fallback if unset)
  REDIS_URL: process.env.REDIS_URL || "",

  // Cloudflare R2 S3-Compatible First-Party Media Storage (Optional — falls back to local disk)
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID || "",
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID || "",
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY || "",
  R2_BUCKET_NAME: process.env.R2_BUCKET_NAME || "",
  R2_PUBLIC_URL: (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, ""),

  // Auth & JWT
  JWT_SECRET: process.env.JWT_SECRET || "dev-change-this-jwt-secret",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
  COOKIE_NAME: process.env.COOKIE_NAME || "shikhai_token",
  COOKIE_DOMAIN: process.env.COOKIE_DOMAIN || "",
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || "",
  BETTER_AUTH_SECRET:
    process.env.BETTER_AUTH_SECRET ||
    process.env.JWT_SECRET ||
    "dev-better-auth-secret-change-in-prod-32chars",
  BETTER_AUTH_URL:
    process.env.BETTER_AUTH_URL ||
    `http://localhost:${Number(process.env.PORT) || 5000}`,

  // Frontend & CORS
  APP_BASE_URL: process.env.APP_BASE_URL || "http://localhost:3000",
  CORS_ORIGINS: parseCsv(process.env.CORS_ORIGINS, [
    "http://localhost:3000",
    "http://localhost:3001",
    "https://app.shikhaibd.com",
    "https://shikhaibd.com",
    "https://www.shikhaibd.com",
  ]),

  // SSLCommerz Sandbox / Live
  SSLCOMMERZ_STORE_ID: process.env.SSLCOMMERZ_STORE_ID || "",
  SSLCOMMERZ_STORE_PASS: process.env.SSLCOMMERZ_STORE_PASS || "",
  SSLCOMMERZ_IS_LIVE: process.env.SSLCOMMERZ_IS_LIVE === "true",

  // EPS Sandbox / Live
  EPS_BASE_URL: process.env.EPS_BASE_URL || "",
  EPS_USERNAME: process.env.EPS_USERNAME || "",
  EPS_PASSWORD: process.env.EPS_PASSWORD || "",
  EPS_HASH_KEY: process.env.EPS_HASH_KEY || "",
  EPS_MERCHANT_ID: process.env.EPS_MERCHANT_ID || "",
  EPS_STORE_ID: process.env.EPS_STORE_ID || "",

  // Payment Gateway & Managed Disbursement Fee Percentages
  EPS_FEE_PERCENT: Number(process.env.EPS_FEE_PERCENT ?? 2.0),
  SSLCOMMERZ_FEE_PERCENT: Number(process.env.SSLCOMMERZ_FEE_PERCENT ?? 2.5),
  PLATFORM_DISBURSEMENT_FEE_PERCENT: Number(
    process.env.PLATFORM_DISBURSEMENT_FEE_PERCENT ?? 1.0
  ),

  // SMTP Email Delivery (Nodemailer)
  SMTP_HOST: process.env.SMTP_HOST || "",
  SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
  SMTP_SECURE: process.env.SMTP_SECURE === "true",
  SMTP_USER: process.env.SMTP_USER || "",
  SMTP_PASS: process.env.SMTP_PASS || "",
  SMTP_FROM: process.env.SMTP_FROM || "",

  // Cloudinary Image Optimization (Auto WebP)
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || "",
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || "",
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || "",

  // Bunny Stream Video Hosting (Paid Tier / Anti-Piracy HLS)
  BUNNY_STREAM_LIBRARY_ID: process.env.BUNNY_STREAM_LIBRARY_ID || "",
  BUNNY_STREAM_API_KEY: process.env.BUNNY_STREAM_API_KEY || "",

  // AI Assistant (OpenRouter — Hybrid DeepSeek Text + Gemini Flash Vision)
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || "",
  OPENROUTER_TEXT_MODEL:
    process.env.OPENROUTER_TEXT_MODEL || "deepseek/deepseek-chat",
  OPENROUTER_VISION_MODEL:
    process.env.OPENROUTER_VISION_MODEL || "google/gemini-2.0-flash-001",
} as const;
