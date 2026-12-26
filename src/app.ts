import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import morgan from "morgan";
import { toNodeHandler } from "better-auth/node";

import { isRedisConnected } from "./config/redis.js";
import { env } from "./config/env.js";
import { getBetterAuth } from "./config/betterAuth.js";
import apiRoutes from "./routes/index.js";
import { notFoundHandler } from "./middlewares/notFound.middleware.js";
import { errorHandler } from "./middlewares/error.middleware.js";

const app = express();

// Trust Coolify / Nginx reverse proxy for secure cookies & client IPs
app.set("trust proxy", 1);

// Security & logging middlewares
app.use(helmet());
app.use(morgan(env.IS_PROD ? "combined" : "dev"));

// Multi-tenant aware CORS (supports main app, *.shikhaibd.com subdomains, localhost)
const isAllowedOrigin = (origin: string): boolean => {
  if (env.CORS_ORIGINS.includes(origin)) return true;
  if (/^https:\/\/([a-z0-9-]+\.)*shikhaibd\.com$/i.test(origin)) return true;
  if (!env.IS_PROD && /^http:\/\/([a-z0-9-]+\.)*localhost(:\d+)?$/i.test(origin)) {
    return true;
  }
  return false;
};

// Payment gateway browser form-POST redirects & IPN callbacks arrive from external gateway origins
// (e.g. sandbox.sslcommerz.com, securepay.sslcommerz.com, pg.eps.com.bd, or "null").
// They do not use browser cookies and are verified server-to-server.
const isPaymentGatewayCallbackPath = (reqPath: string): boolean =>
  /^\/api\/v1\/payments\/(sslcommerz|eps)\/(success|fail|cancel|ipn)(\/|$)/i.test(
    reqPath
  );

app.use(
  cors((req, callback) => {
    if (isPaymentGatewayCallbackPath(req.path)) {
      callback(null, { origin: true, credentials: false });
      return;
    }

    const origin = req.header("Origin");
    // Allow non-browser requests (server-to-server, mobile apps, health checks)
    if (!origin || isAllowedOrigin(origin)) {
      callback(null, { origin: true, credentials: true });
      return;
    }

    callback(new Error(`CORS blocked for origin: ${origin}`));
  })
);

app.use(cookieParser());

// Mount Better Auth handler BEFORE express.json() (required for Express 5)
app.all("/api/auth/{*splat}", (req, res, next) => {
  try {
    const handler = toNodeHandler(getBetterAuth());
    void handler(req, res);
  } catch (error) {
    next(error);
  }
});

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Pre-launch indexing lock: prevent search engines from indexing API endpoints
app.use((_req, res, next) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  next();
});

app.get("/robots.txt", (_req, res) => {
  res.type("text/plain").send("User-agent: *\nDisallow: /\n");
});

app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "ShikhaiBD LMS API is running",
    service: "api.shikhaibd.com",
    health: "/health",
  });
});

app.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    status: "ok",
    service: "api.shikhaibd.com",
    environment: env.NODE_ENV,
    cache: isRedisConnected() ? "connected" : "fallback",
  });
});

app.use("/api/v1", apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
