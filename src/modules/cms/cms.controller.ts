import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import * as cmsService from "./cms.service.js";

// ---------------------------------------------------------------------------
// OWNER MANAGEMENT CONTROLLERS (JWT + Instructor / Moderator / Admin)
// ---------------------------------------------------------------------------

export const getSiteSettings = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const settings = await cmsService.getOrCreateSiteSettings(ownerId);
  sendResponse(res, { message: "Site settings loaded", data: settings });
});

export const updateSiteSettings = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const updated = await cmsService.updateSiteSettings(ownerId, req.body);
  sendResponse(res, { message: "Website settings saved", data: updated });
});

export const listBlogPosts = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  const posts = await cmsService.listOwnerBlogPosts(ownerId, status);
  sendResponse(res, { message: "Blog posts loaded", data: posts });
});

export const createBlogPost = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const post = await cmsService.createOwnerBlogPost(ownerId, req.body);
  sendResponse(res, { statusCode: 201, message: "Blog post created", data: post });
});

export const updateBlogPost = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const post = await cmsService.updateOwnerBlogPost(
    ownerId,
    String(req.params.id),
    req.body
  );
  sendResponse(res, { message: "Blog post updated", data: post });
});

export const deleteBlogPost = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  await cmsService.deleteOwnerBlogPost(ownerId, String(req.params.id));
  sendResponse(res, { message: "Blog post deleted" });
});

export const seedStarterBlogs = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const result = await cmsService.seedStarterBlogPosts(ownerId, true);
  sendResponse(res, {
    statusCode: 201,
    message:
      result.seeded > 0
        ? `${result.seeded} starter SEO articles added!`
        : "Starter articles already exist.",
    data: result,
  });
});

export const listDocs = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const docs = await cmsService.listOwnerDocs(ownerId);
  sendResponse(res, { message: "Documentation articles loaded", data: docs });
});

export const createDoc = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const doc = await cmsService.createOwnerDoc(ownerId, req.body);
  sendResponse(res, { statusCode: 201, message: "Doc article created", data: doc });
});

export const updateDoc = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const doc = await cmsService.updateOwnerDoc(
    ownerId,
    String(req.params.id),
    req.body
  );
  sendResponse(res, { message: "Doc article updated", data: doc });
});

export const deleteDoc = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  await cmsService.deleteOwnerDoc(ownerId, String(req.params.id));
  sendResponse(res, { message: "Doc article deleted" });
});

export const seedStarterDocs = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const result = await cmsService.seedStarterDocs(ownerId, true);
  sendResponse(res, {
    statusCode: 201,
    message:
      result.seeded > 0
        ? `${result.seeded} starter documentation guides added!`
        : "Starter docs already exist.",
    data: result,
  });
});

export const listPages = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const pages = await cmsService.listOwnerPages(ownerId);
  sendResponse(res, { message: "Pages loaded", data: pages });
});

export const createPage = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const page = await cmsService.createOwnerPage(ownerId, req.body);
  sendResponse(res, { statusCode: 201, message: "Page created", data: page });
});

export const updatePage = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const page = await cmsService.updateOwnerPage(
    ownerId,
    String(req.params.id),
    req.body
  );
  sendResponse(res, { message: "Page updated", data: page });
});

export const deletePage = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  await cmsService.deleteOwnerPage(ownerId, String(req.params.id));
  sendResponse(res, { message: "Page deleted" });
});

export const seedStarterPages = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const result = await cmsService.seedStarterPages(ownerId, true);
  sendResponse(res, {
    statusCode: 201,
    message:
      result.seeded > 0
        ? `${result.seeded} starter pages (Privacy, Terms, Refund, How It Works) added!`
        : "Starter pages already exist.",
    data: result,
  });
});

export const listRedirects = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const redirects = await cmsService.listOwnerRedirects(ownerId);
  sendResponse(res, { message: "Redirects loaded", data: redirects });
});

export const createRedirect = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const redirect = await cmsService.createOwnerRedirect(ownerId, req.body);
  sendResponse(res, { statusCode: 201, message: "Redirect created", data: redirect });
});

export const deleteRedirect = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  await cmsService.deleteOwnerRedirect(ownerId, String(req.params.id));
  sendResponse(res, { message: "Redirect deleted" });
});

export const listLeads = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const type = typeof req.query.type === "string" ? req.query.type : undefined;
  const leads = await cmsService.listOwnerLeads(ownerId, type);
  sendResponse(res, { message: "Leads loaded", data: leads });
});

export const updateLeadStatus = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const updated = await cmsService.updateOwnerLeadStatus(
    ownerId,
    String(req.params.id),
    String(req.body.status)
  );
  sendResponse(res, { message: "Lead status updated", data: updated });
});

export const deleteLead = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  await cmsService.deleteOwnerLead(ownerId, String(req.params.id));
  sendResponse(res, { message: "Lead deleted" });
});

export const replyToLead = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const updated = await cmsService.replyToOwnerLead(
    ownerId,
    String(req.params.id),
    {
      subject: req.body.subject,
      replyMessage: req.body.replyMessage,
    }
  );
  sendResponse(res, { message: "Reply email sent successfully", data: updated });
});

export const testSmtpEmail = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const result = await cmsService.sendTestSmtpEmail(
    ownerId,
    String(req.body.toEmail)
  );
  sendResponse(res, { message: "Test email sent successfully", data: result });
});

export const triggerIndexNow = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = cmsService.resolveOwnerIdFromAuth(req.user!);
  const urls = Array.isArray(req.body?.urls) ? req.body.urls.map(String) : [];
  const result = await cmsService.pingIndexNow(ownerId, urls);
  sendResponse(res, { message: "IndexNow request processed", data: result });
});

// ---------------------------------------------------------------------------
// PUBLIC STOREFRONT CONTROLLERS
// ---------------------------------------------------------------------------

const extractTenantQuery = (req: Request) => ({
  host: typeof req.query.host === "string" ? req.query.host : undefined,
  academySlug:
    typeof req.query.academySlug === "string" ? req.query.academySlug : undefined,
});

export const getPublicStorefront = asyncHandler(async (req: Request, res: Response) => {
  const data = await cmsService.getPublicStorefrontBundle(extractTenantQuery(req));
  sendResponse(res, { message: "Storefront data loaded", data });
});

export const getPublicBlogs = asyncHandler(async (req: Request, res: Response) => {
  const data = await cmsService.getPublicBlogList({
    ...extractTenantQuery(req),
    category: typeof req.query.category === "string" ? req.query.category : undefined,
    search: typeof req.query.search === "string" ? req.query.search : undefined,
  });
  sendResponse(res, { message: "Published blogs loaded", data });
});

export const getPublicBlogBySlug = asyncHandler(async (req: Request, res: Response) => {
  const data = await cmsService.getPublicBlogDetail({
    ...extractTenantQuery(req),
    slug: String(req.params.slug),
  });
  sendResponse(res, { message: "Blog article loaded", data });
});

export const getPublicDocs = asyncHandler(async (req: Request, res: Response) => {
  const data = await cmsService.getPublicDocList(extractTenantQuery(req));
  sendResponse(res, { message: "Published docs loaded", data });
});

export const getPublicDocBySlug = asyncHandler(async (req: Request, res: Response) => {
  const data = await cmsService.getPublicDocDetail({
    ...extractTenantQuery(req),
    slug: String(req.params.slug),
  });
  sendResponse(res, { message: "Doc article loaded", data });
});

export const getPublicPageBySlug = asyncHandler(async (req: Request, res: Response) => {
  const data = await cmsService.getPublicPageDetail({
    ...extractTenantQuery(req),
    slug: String(req.params.slug),
  });
  sendResponse(res, { message: "Page loaded", data });
});

export const getPublicSitemap = asyncHandler(async (req: Request, res: Response) => {
  const data = await cmsService.getPublicSitemapData(extractTenantQuery(req));
  sendResponse(res, { message: "Sitemap data loaded", data });
});

export const submitPublicLead = asyncHandler(async (req: Request, res: Response) => {
  const result = await cmsService.submitPublicLead(req.body);
  sendResponse(res, {
    statusCode: 201,
    message:
      req.body.type === "newsletter"
        ? "Subscribed successfully"
        : "Message sent successfully",
    data: result,
  });
});
