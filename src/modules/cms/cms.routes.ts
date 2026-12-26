import { type NextFunction, type Request, type Response, Router } from "express";
import { incrementDistributedRateLimit } from "../../config/redis.js";
import {
  verifyAcademyOwner,
  verifyModerator,
  verifyToken,
} from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import * as cmsController from "./cms.controller.js";
import {
  cmsMediaUpload,
  serveFirstPartyMedia,
  uploadFirstPartyMedia,
} from "./cms.media.js";
import {
  createRedirectSchema,
  replyLeadSchema,
  submitPublicLeadSchema,
  testSmtpSchema,
  updateLeadStatusSchema,
  updateSiteSettingsSchema,
  upsertBlogPostSchema,
  upsertDocArticleSchema,
  upsertTenantPageSchema,
} from "./cms.validation.js";

const router = Router();

// Lightweight per-IP rate limiter for public contact lead submissions
// (max 5 requests per 10 minutes per IP) to prevent spam/email flooding.
const LEAD_RATE_WINDOW_MS = 10 * 60 * 1000;
const LEAD_RATE_MAX_REQUESTS = 5;
const leadRateBuckets = new Map<string, { count: number; resetAt: number }>();

const publicLeadRateLimiter = async (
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

  // Prefer distributed Redis rate limit when Redis is configured (multi-replica safe)
  const distributed = await incrementDistributedRateLimit(
    `ratelimit:cms:lead:${clientKey}`,
    Math.ceil(LEAD_RATE_WINDOW_MS / 1000)
  );
  if (distributed) {
    if (distributed.count > LEAD_RATE_MAX_REQUESTS) {
      res.setHeader("Retry-After", String(distributed.ttlSeconds));
      return res.status(429).json({
        success: false,
        message: "Too many messages submitted. Please wait a few minutes and try again.",
      });
    }
    return next();
  }

  // Fallback to per-process in-memory bucket when Redis is not configured
  if (leadRateBuckets.size > 1000) {
    for (const [key, entry] of leadRateBuckets.entries()) {
      if (entry.resetAt <= now) leadRateBuckets.delete(key);
    }
  }

  const bucket = leadRateBuckets.get(clientKey);
  if (!bucket || bucket.resetAt <= now) {
    leadRateBuckets.set(clientKey, { count: 1, resetAt: now + LEAD_RATE_WINDOW_MS });
    return next();
  }

  if (bucket.count >= LEAD_RATE_MAX_REQUESTS) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader("Retry-After", String(retryAfterSec));
    return res.status(429).json({
      success: false,
      message: "Too many messages submitted. Please wait a few minutes and try again.",
    });
  }

  bucket.count += 1;
  return next();
};

// ---------------------------------------------------------------------------
// PUBLIC STOREFRONT CMS ENDPOINTS (resolved via ?host= or ?academySlug=)
// ---------------------------------------------------------------------------
router.get("/public/storefront", cmsController.getPublicStorefront);
router.get("/public/blogs", cmsController.getPublicBlogs);
router.get("/public/blogs/:slug", cmsController.getPublicBlogBySlug);
router.get("/public/docs", cmsController.getPublicDocs);
router.get("/public/docs/:slug", cmsController.getPublicDocBySlug);
router.get("/public/pages/:slug", cmsController.getPublicPageBySlug);
router.get("/public/sitemap", cmsController.getPublicSitemap);
router.get("/media/:filename", serveFirstPartyMedia);
router.post(
  "/public/leads",
  publicLeadRateLimiter,
  validateRequest(submitPublicLeadSchema),
  cmsController.submitPublicLead
);

// ---------------------------------------------------------------------------
// PRIVATE OWNER / STAFF CMS MANAGEMENT ENDPOINTS
// ---------------------------------------------------------------------------
router.use("/manage", verifyToken, verifyModerator);

router.get("/manage/settings", cmsController.getSiteSettings);
router.patch(
  "/manage/settings",
  verifyAcademyOwner,
  validateRequest(updateSiteSettingsSchema),
  cmsController.updateSiteSettings
);
router.post(
  "/manage/settings/test-smtp",
  verifyAcademyOwner,
  validateRequest(testSmtpSchema),
  cmsController.testSmtpEmail
);

router.get("/manage/blogs", cmsController.listBlogPosts);
router.post("/manage/blogs/seed-starter", cmsController.seedStarterBlogs);
router.post(
  "/manage/blogs",
  validateRequest(upsertBlogPostSchema),
  cmsController.createBlogPost
);
router.patch(
  "/manage/blogs/:id",
  validateRequest(upsertBlogPostSchema),
  cmsController.updateBlogPost
);
router.delete("/manage/blogs/:id", cmsController.deleteBlogPost);

router.get("/manage/docs", cmsController.listDocs);
router.post("/manage/docs/seed-starter", cmsController.seedStarterDocs);
router.post(
  "/manage/docs",
  validateRequest(upsertDocArticleSchema),
  cmsController.createDoc
);
router.patch(
  "/manage/docs/:id",
  validateRequest(upsertDocArticleSchema),
  cmsController.updateDoc
);
router.delete("/manage/docs/:id", cmsController.deleteDoc);

router.get("/manage/pages", cmsController.listPages);
router.post("/manage/pages/seed-starter", cmsController.seedStarterPages);
router.post(
  "/manage/pages",
  validateRequest(upsertTenantPageSchema),
  cmsController.createPage
);
router.patch(
  "/manage/pages/:id",
  validateRequest(upsertTenantPageSchema),
  cmsController.updatePage
);
router.delete("/manage/pages/:id", cmsController.deletePage);

router.get("/manage/redirects", cmsController.listRedirects);
router.post(
  "/manage/redirects",
  validateRequest(createRedirectSchema),
  cmsController.createRedirect
);
router.delete("/manage/redirects/:id", cmsController.deleteRedirect);

router.get("/manage/leads", cmsController.listLeads);
router.patch(
  "/manage/leads/:id",
  validateRequest(updateLeadStatusSchema),
  cmsController.updateLeadStatus
);
router.post(
  "/manage/leads/:id/reply",
  validateRequest(replyLeadSchema),
  cmsController.replyToLead
);
router.delete("/manage/leads/:id", cmsController.deleteLead);

router.post("/manage/indexnow", cmsController.triggerIndexNow);
router.post(
  "/manage/media",
  cmsMediaUpload.single("file"),
  uploadFirstPartyMedia
);

export default router;
