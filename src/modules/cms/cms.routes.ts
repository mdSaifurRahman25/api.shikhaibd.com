import { Router } from "express";
import { verifyModerator, verifyToken } from "../../middlewares/auth.middleware.js";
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
  validateRequest(updateSiteSettingsSchema),
  cmsController.updateSiteSettings
);
router.post(
  "/manage/settings/test-smtp",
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
