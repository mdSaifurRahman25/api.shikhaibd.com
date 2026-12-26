import crypto from "node:crypto";
import mongoose from "mongoose";
import { AppError } from "../../utils/AppError.js";
import { encryptSecret } from "../../utils/crypto.js";
import { sendEmail } from "../../utils/mailer.js";
import { User } from "../users/user.model.js";
import { Course } from "../courses/course.model.js";
import { TenantSiteSetting } from "./tenantSiteSetting.model.js";
import { TenantBlogPost } from "./tenantBlogPost.model.js";
import { TenantDocArticle } from "./tenantDocArticle.model.js";
import { TenantPage } from "./tenantPage.model.js";
import { TenantLead } from "./tenantLead.model.js";
import { TenantRedirect } from "./tenantRedirect.model.js";

const RESERVED_SUBDOMAINS = new Set([
  "www",
  "app",
  "api",
  "webbackend",
  "admin",
  "mail",
  "ftp",
]);

/**
 * Resolves the Academy Owner ID for an authenticated dashboard user.
 * Instructors manage their own academy; academy moderators manage their parent tenantInstructorId.
 */
export const resolveOwnerIdFromAuth = (user: {
  id: string;
  role: string;
  tenantInstructorId?: string;
}): mongoose.Types.ObjectId => {
  const targetId =
    user.role === "moderator" && user.tenantInstructorId
      ? user.tenantInstructorId
      : user.id;
  if (!mongoose.isValidObjectId(targetId)) {
    throw new AppError("Invalid academy owner context", 400);
  }
  return new mongoose.Types.ObjectId(targetId);
};

/**
 * Resolves a public tenant academy owner by either host (subdomain or custom domain) or academySlug.
 */
export const resolvePublicTenantOwner = async (params: {
  host?: string;
  academySlug?: string;
}) => {
  const selectFields =
    "name avatar academyName academySlug customDomain isCustomDomainVerified academyBrand subscriptionPlan email";

  if (params.academySlug) {
    const owner = await User.findOne({
      academySlug: params.academySlug.toLowerCase().trim(),
      role: { $in: ["instructor", "admin"] },
      isBlocked: false,
    })
      .select(selectFields)
      .lean();
    if (!owner) {
      throw new AppError("Academy not found", 404);
    }
    return owner;
  }

  const rawHost = String(params.host || "")
    .toLowerCase()
    .trim()
    .split(":")[0];

  if (!rawHost) {
    throw new AppError("Either host or academySlug is required", 400);
  }

  const subdomainMatch =
    rawHost.match(/^([a-z0-9-]+)\.shikhaibd\.com$/i) ||
    rawHost.match(/^([a-z0-9-]+)\.localhost$/i);

  let owner = null;
  if (subdomainMatch && !RESERVED_SUBDOMAINS.has(subdomainMatch[1])) {
    owner = await User.findOne({
      academySlug: subdomainMatch[1].toLowerCase(),
      role: { $in: ["instructor", "admin"] },
      isBlocked: false,
    })
      .select(selectFields)
      .lean();
  } else {
    const cleanDomain = rawHost.replace(/^www\./, "");
    owner = await User.findOne({
      customDomain: cleanDomain,
      role: { $in: ["instructor", "admin"] },
      isBlocked: false,
    })
      .select(selectFields)
      .lean();
  }

  if (!owner) {
    throw new AppError("Academy not found for this domain", 404);
  }
  return owner;
};

const estimateReadingTime = (
  sections: Array<{
    heading?: string;
    paragraphs?: string[];
    bullets?: string[];
    body?: string;
  }> = []
): number => {
  const text = sections
    .map((s) =>
      [
        s.heading || "",
        s.body || "",
        ...(s.paragraphs || []),
        ...(s.bullets || []),
      ].join(" ")
    )
    .join(" ");
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
};

const buildPublishedBlogQuery = (
  ownerId: mongoose.Types.ObjectId
): Record<string, unknown> => ({
  ownerId,
  $or: [
    { status: "published" },
    { status: "scheduled", scheduledAt: { $lte: new Date() } },
  ],
});

// ---------------------------------------------------------------------------
// 1. SITE SETTINGS & TEMPLATE CONFIGURATION
// ---------------------------------------------------------------------------

const sanitizeSiteSettings = <T extends Record<string, unknown>>(doc: T): T => {
  const clone = { ...doc } as Record<string, unknown>;
  const smtp = clone.smtpConfig as Record<string, unknown> | undefined;
  if (smtp) {
    clone.smtpConfig = {
      enabled: Boolean(smtp.enabled),
      host: smtp.host || "",
      port: smtp.port || 587,
      secure: Boolean(smtp.secure),
      user: smtp.user || "",
      fromName: smtp.fromName || "",
      fromEmail: smtp.fromEmail || "",
      hasPassword: Boolean(smtp.passEncrypted),
    };
  }
  return clone as T;
};

export const getRawSiteSettings = async (
  ownerId: mongoose.Types.ObjectId
) => {
  const settings = await TenantSiteSetting.findOne({ ownerId }).lean();
  if (settings) return settings;

  const owner = await User.findById(ownerId)
    .select("name email academyName academySlug academyBrand")
    .lean();

  const academyName = owner?.academyName || owner?.name || "My Academy";
  const brand = (owner as { academyBrand?: Record<string, string> } | null)
    ?.academyBrand;

  const created = await TenantSiteSetting.create({
    ownerId,
    templateId: "editorial-emerald",
    siteName: academyName,
    siteTagline:
      brand?.tagline ||
      `Learn practical skills with structured courses at ${academyName}.`,
    logoUrl: brand?.logoUrl || "",
    defaultTitle: `${academyName} — Online Courses & Learning Portal`,
    titleTemplate: `%s | ${academyName}`,
    defaultDescription:
      brand?.description ||
      `Explore structured courses, expert mentorship, and verified certificates at ${academyName}.`,
    footerDescription:
      brand?.description ||
      `${academyName} — empowering learners with high-impact online courses.`,
    footerCopyright: `© ${new Date().getFullYear()} ${academyName}. All rights reserved.`,
    supportEmail: brand?.supportEmail || owner?.email || "",
    whatsappNumber: brand?.whatsappNumber || "",
    phoneNumber: brand?.phone || "",
    address: brand?.address || "",
    allowIndexing: false,
    allowFollow: false,
    indexNowKey: crypto.randomBytes(16).toString("hex"),
  });

  return created.toObject();
};

export const getOrCreateSiteSettings = async (
  ownerId: mongoose.Types.ObjectId
) => {
  const raw = await getRawSiteSettings(ownerId);
  return sanitizeSiteSettings(
    raw as unknown as Record<string, unknown>
  ) as unknown as typeof raw;
};

export const updateSiteSettings = async (
  ownerId: mongoose.Types.ObjectId,
  payload: Record<string, unknown>
) => {
  const existing = await getRawSiteSettings(ownerId);
  const nextPayload: Record<string, unknown> = { ...payload };

  if (payload.smtpConfig && typeof payload.smtpConfig === "object") {
    const incoming = payload.smtpConfig as Record<string, unknown>;
    const existingSmtp = (existing.smtpConfig || {}) as Record<string, unknown>;
    const rawPass =
      typeof incoming.pass === "string" ? incoming.pass.trim() : "";

    nextPayload.smtpConfig = {
      enabled:
        incoming.enabled !== undefined
          ? Boolean(incoming.enabled)
          : Boolean(existingSmtp.enabled),
      host:
        incoming.host !== undefined
          ? String(incoming.host)
          : String(existingSmtp.host || ""),
      port:
        incoming.port !== undefined
          ? Number(incoming.port) || 587
          : Number(existingSmtp.port) || 587,
      secure:
        incoming.secure !== undefined
          ? Boolean(incoming.secure)
          : Boolean(existingSmtp.secure),
      user:
        incoming.user !== undefined
          ? String(incoming.user)
          : String(existingSmtp.user || ""),
      fromName:
        incoming.fromName !== undefined
          ? String(incoming.fromName)
          : String(existingSmtp.fromName || ""),
      fromEmail:
        incoming.fromEmail !== undefined
          ? String(incoming.fromEmail)
          : String(existingSmtp.fromEmail || ""),
      passEncrypted: rawPass
        ? encryptSecret(rawPass)
        : String(existingSmtp.passEncrypted || ""),
    };
  }

  const updated = await TenantSiteSetting.findOneAndUpdate(
    { ownerId },
    { $set: nextPayload },
    { new: true, runValidators: true }
  ).lean();

  return updated
    ? sanitizeSiteSettings(updated as unknown as Record<string, unknown>)
    : null;
};

// ---------------------------------------------------------------------------
// 2. BLOG POSTS (DRAFT / SCHEDULED / PUBLISHED)
// ---------------------------------------------------------------------------

export const listOwnerBlogPosts = async (
  ownerId: mongoose.Types.ObjectId,
  status?: string
) => {
  const filter: Record<string, unknown> = { ownerId };
  if (status && ["draft", "scheduled", "published"].includes(status)) {
    filter.status = status;
  }
  return TenantBlogPost.find(filter).sort({ updatedAt: -1 }).lean();
};

export const createOwnerBlogPost = async (
  ownerId: mongoose.Types.ObjectId,
  payload: Record<string, unknown>
) => {
  const owner = await User.findById(ownerId).select("name avatar").lean();
  const sections = Array.isArray(payload.sections) ? payload.sections : [];
  const readingTimeMinutes = estimateReadingTime(sections);

  const doc = await TenantBlogPost.create({
    ...payload,
    ownerId,
    authorName: (payload.authorName as string) || owner?.name || "Instructor",
    authorAvatar: (payload.authorAvatar as string) || owner?.avatar || "",
    readingTimeMinutes,
    publishedAt: payload.publishedAt
      ? new Date(String(payload.publishedAt))
      : new Date(),
    scheduledAt: payload.scheduledAt
      ? new Date(String(payload.scheduledAt))
      : null,
  });

  return doc.toObject();
};

export const updateOwnerBlogPost = async (
  ownerId: mongoose.Types.ObjectId,
  postId: string,
  payload: Record<string, unknown>
) => {
  if (!mongoose.isValidObjectId(postId)) {
    throw new AppError("Invalid blog post ID", 400);
  }
  const sections = Array.isArray(payload.sections) ? payload.sections : undefined;
  const updateData: Record<string, unknown> = {
    ...payload,
    ...(sections ? { readingTimeMinutes: estimateReadingTime(sections) } : {}),
  };
  if (payload.publishedAt) {
    updateData.publishedAt = new Date(String(payload.publishedAt));
  }
  if (payload.scheduledAt !== undefined) {
    updateData.scheduledAt = payload.scheduledAt
      ? new Date(String(payload.scheduledAt))
      : null;
  }

  const updated = await TenantBlogPost.findOneAndUpdate(
    { _id: postId, ownerId },
    { $set: updateData },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError("Blog post not found", 404);
  }
  return updated;
};

export const deleteOwnerBlogPost = async (
  ownerId: mongoose.Types.ObjectId,
  postId: string
) => {
  if (!mongoose.isValidObjectId(postId)) {
    throw new AppError("Invalid blog post ID", 400);
  }
  const deleted = await TenantBlogPost.findOneAndDelete({
    _id: postId,
    ownerId,
  }).lean();
  if (!deleted) {
    throw new AppError("Blog post not found", 404);
  }
  return deleted;
};

// ---------------------------------------------------------------------------
// 3. DOC ARTICLES
// ---------------------------------------------------------------------------

export const listOwnerDocs = async (ownerId: mongoose.Types.ObjectId) => {
  return TenantDocArticle.find({ ownerId })
    .sort({ category: 1, order: 1, updatedAt: -1 })
    .lean();
};

export const createOwnerDoc = async (
  ownerId: mongoose.Types.ObjectId,
  payload: Record<string, unknown>
) => {
  const sections = Array.isArray(payload.sections) ? payload.sections : [];
  const doc = await TenantDocArticle.create({
    ...payload,
    ownerId,
    readingTimeMinutes: estimateReadingTime(sections),
  });
  return doc.toObject();
};

export const updateOwnerDoc = async (
  ownerId: mongoose.Types.ObjectId,
  docId: string,
  payload: Record<string, unknown>
) => {
  if (!mongoose.isValidObjectId(docId)) {
    throw new AppError("Invalid doc ID", 400);
  }
  const sections = Array.isArray(payload.sections) ? payload.sections : undefined;
  const updated = await TenantDocArticle.findOneAndUpdate(
    { _id: docId, ownerId },
    {
      $set: {
        ...payload,
        ...(sections
          ? { readingTimeMinutes: estimateReadingTime(sections) }
          : {}),
      },
    },
    { new: true, runValidators: true }
  ).lean();
  if (!updated) {
    throw new AppError("Doc article not found", 404);
  }
  return updated;
};

export const deleteOwnerDoc = async (
  ownerId: mongoose.Types.ObjectId,
  docId: string
) => {
  if (!mongoose.isValidObjectId(docId)) {
    throw new AppError("Invalid doc ID", 400);
  }
  const deleted = await TenantDocArticle.findOneAndDelete({
    _id: docId,
    ownerId,
  }).lean();
  if (!deleted) {
    throw new AppError("Doc article not found", 404);
  }
  return deleted;
};

// ---------------------------------------------------------------------------
// 4. CUSTOM & STANDARD PAGES
// ---------------------------------------------------------------------------

export const listOwnerPages = async (ownerId: mongoose.Types.ObjectId) => {
  return TenantPage.find({ ownerId }).sort({ updatedAt: -1 }).lean();
};

export const createOwnerPage = async (
  ownerId: mongoose.Types.ObjectId,
  payload: Record<string, unknown>
) => {
  const page = await TenantPage.create({ ...payload, ownerId });
  return page.toObject();
};

export const updateOwnerPage = async (
  ownerId: mongoose.Types.ObjectId,
  pageId: string,
  payload: Record<string, unknown>
) => {
  if (!mongoose.isValidObjectId(pageId)) {
    throw new AppError("Invalid page ID", 400);
  }
  const updated = await TenantPage.findOneAndUpdate(
    { _id: pageId, ownerId },
    { $set: payload },
    { new: true, runValidators: true }
  ).lean();
  if (!updated) {
    throw new AppError("Page not found", 404);
  }
  return updated;
};

export const deleteOwnerPage = async (
  ownerId: mongoose.Types.ObjectId,
  pageId: string
) => {
  if (!mongoose.isValidObjectId(pageId)) {
    throw new AppError("Invalid page ID", 400);
  }
  const deleted = await TenantPage.findOneAndDelete({
    _id: pageId,
    ownerId,
  }).lean();
  if (!deleted) {
    throw new AppError("Page not found", 404);
  }
  return deleted;
};

// ---------------------------------------------------------------------------
// 5. REDIRECTS (301 / 302)
// ---------------------------------------------------------------------------

export const listOwnerRedirects = async (ownerId: mongoose.Types.ObjectId) => {
  return TenantRedirect.find({ ownerId }).sort({ createdAt: -1 }).lean();
};

export const createOwnerRedirect = async (
  ownerId: mongoose.Types.ObjectId,
  payload: Record<string, unknown>
) => {
  const doc = await TenantRedirect.create({ ...payload, ownerId });
  return doc.toObject();
};

export const deleteOwnerRedirect = async (
  ownerId: mongoose.Types.ObjectId,
  redirectId: string
) => {
  if (!mongoose.isValidObjectId(redirectId)) {
    throw new AppError("Invalid redirect ID", 400);
  }
  const deleted = await TenantRedirect.findOneAndDelete({
    _id: redirectId,
    ownerId,
  }).lean();
  if (!deleted) {
    throw new AppError("Redirect not found", 404);
  }
  return deleted;
};

// ---------------------------------------------------------------------------
// 6. LEADS & NEWSLETTER SUBSCRIBERS
// ---------------------------------------------------------------------------

export const listOwnerLeads = async (
  ownerId: mongoose.Types.ObjectId,
  type?: string
) => {
  const filter: Record<string, unknown> = { ownerId };
  if (type === "contact" || type === "newsletter") {
    filter.type = type;
  }
  return TenantLead.find(filter).sort({ createdAt: -1 }).limit(300).lean();
};

export const updateOwnerLeadStatus = async (
  ownerId: mongoose.Types.ObjectId,
  leadId: string,
  status: string
) => {
  if (!mongoose.isValidObjectId(leadId)) {
    throw new AppError("Invalid lead ID", 400);
  }
  const updated = await TenantLead.findOneAndUpdate(
    { _id: leadId, ownerId },
    { $set: { status } },
    { new: true }
  ).lean();
  if (!updated) {
    throw new AppError("Lead not found", 404);
  }
  return updated;
};

export const deleteOwnerLead = async (
  ownerId: mongoose.Types.ObjectId,
  leadId: string
) => {
  if (!mongoose.isValidObjectId(leadId)) {
    throw new AppError("Invalid lead ID", 400);
  }
  const deleted = await TenantLead.findOneAndDelete({
    _id: leadId,
    ownerId,
  }).lean();
  if (!deleted) {
    throw new AppError("Lead not found", 404);
  }
  return deleted;
};

export const submitPublicLead = async (payload: {
  host?: string;
  academySlug?: string;
  type: "contact" | "newsletter";
  name?: string;
  email: string;
  phone?: string;
  subject?: string;
  message?: string;
  sourcePath?: string;
  company?: string;
}) => {
  // Silent honeypot protection against bots
  if (payload.company && payload.company.trim().length > 0) {
    return { accepted: true };
  }

  const owner = await resolvePublicTenantOwner({
    host: payload.host,
    academySlug: payload.academySlug,
  });

  if (payload.type === "newsletter") {
    const existing = await TenantLead.findOne({
      ownerId: owner._id,
      type: "newsletter",
      email: payload.email.toLowerCase().trim(),
    }).lean();
    if (existing) {
      return { accepted: true, duplicate: true };
    }
  }

  await TenantLead.create({
    ownerId: owner._id,
    type: payload.type,
    name: payload.name || "",
    email: payload.email.toLowerCase().trim(),
    phone: payload.phone || "",
    subject: payload.subject || "",
    message: payload.message || "",
    sourcePath: payload.sourcePath || "/",
  });

  // Best-effort email notification to academy owner on contact inquiry
  if (payload.type === "contact") {
    try {
      const rawSettings = await getRawSiteSettings(
        new mongoose.Types.ObjectId(owner._id)
      );
      const notifyTo =
        rawSettings.supportEmail?.trim() ||
        (owner as { email?: string }).email?.trim();
      const brandName =
        rawSettings.siteName || owner.academyName || owner.name || "Academy";

      if (notifyTo) {
        await sendEmail({
          to: notifyTo,
          subject: `[${brandName}] New Contact Inquiry: ${
            payload.subject || "Website Message"
          }`,
          text: `New message from ${payload.name || "Visitor"} (${
            payload.email
          })${payload.phone ? ` | Phone: ${payload.phone}` : ""}:\n\n${
            payload.message || ""
          }`,
          html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
            <h2 style="margin:0 0 12px;color:#111827;">New Contact Inquiry — ${brandName}</h2>
            <p style="margin:4px 0;"><strong>Name:</strong> ${payload.name || "Visitor"}</p>
            <p style="margin:4px 0;"><strong>Email:</strong> ${payload.email}</p>
            ${payload.phone ? `<p style="margin:4px 0;"><strong>Phone:</strong> ${payload.phone}</p>` : ""}
            ${payload.subject ? `<p style="margin:4px 0;"><strong>Subject:</strong> ${payload.subject}</p>` : ""}
            <div style="margin-top:16px;padding:16px;background:#f9fafb;border-radius:8px;white-space:pre-line;">${payload.message || ""}</div>
          </div>`,
          brand: {
            brandName,
            replyTo: payload.email,
            customSmtp: rawSettings.smtpConfig,
          },
        });
      }
    } catch (err) {
      console.error("[CMS Contact Notify Email Warning]:", err);
    }
  }

  return { accepted: true };
};

export const replyToOwnerLead = async (
  ownerId: mongoose.Types.ObjectId,
  leadId: string,
  payload: { subject?: string; replyMessage: string }
) => {
  if (!mongoose.isValidObjectId(leadId)) {
    throw new AppError("Invalid lead ID", 400);
  }
  const lead = await TenantLead.findOne({ _id: leadId, ownerId });
  if (!lead) {
    throw new AppError("Lead not found", 404);
  }

  const rawSettings = await getRawSiteSettings(ownerId);
  const brandName = rawSettings.siteName || "Academy Support";
  const replySubject =
    payload.subject?.trim() ||
    `Re: ${lead.subject || "Your inquiry"} — ${brandName}`;

  await sendEmail({
    to: lead.email,
    subject: replySubject,
    text: payload.replyMessage,
    html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#111827;">${brandName}</h2>
      <p style="color:#374151;white-space:pre-line;line-height:1.6;">${payload.replyMessage}</p>
      <hr style="margin:20px 0;border:none;border-top:1px solid #e5e7eb;" />
      <p style="font-size:12px;color:#6b7280;">Sent by ${brandName}</p>
    </div>`,
    brand: {
      brandName,
      replyTo: rawSettings.supportEmail || undefined,
      customSmtp: rawSettings.smtpConfig,
    },
  });

  lead.replyMessage = payload.replyMessage;
  lead.repliedAt = new Date();
  lead.status = "replied";
  await lead.save();

  return lead.toObject();
};

export const sendTestSmtpEmail = async (
  ownerId: mongoose.Types.ObjectId,
  toEmail: string
) => {
  const rawSettings = await getRawSiteSettings(ownerId);
  const brandName = rawSettings.siteName || "My Academy";

  await sendEmail({
    to: toEmail,
    subject: `[${brandName}] Test Email — SMTP Configuration Verified`,
    text: `Hello! Your email configuration for ${brandName} is working properly.`,
    html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
      <h2 style="margin:0 0 10px;color:#1B6B44;">Email Server Connected ✓</h2>
      <p style="color:#374151;line-height:1.6;">This is a test message confirming that email delivery for <strong>${brandName}</strong> is configured and working properly.</p>
    </div>`,
    brand: {
      brandName,
      replyTo: rawSettings.supportEmail || undefined,
      customSmtp: rawSettings.smtpConfig,
    },
  });

  return { sent: true, toEmail };
};

// ---------------------------------------------------------------------------
// 7. INDEXNOW PING (OWNER ACTION)
// ---------------------------------------------------------------------------

export const pingIndexNow = async (
  ownerId: mongoose.Types.ObjectId,
  urls: string[]
) => {
  const settings = await getOrCreateSiteSettings(ownerId);
  if (!settings.allowIndexing) {
    throw new AppError(
      "Search engine indexing is currently disabled (No-Index). Enable indexing in Website Settings first.",
      400
    );
  }
  if (!urls.length) {
    throw new AppError("At least one URL is required", 400);
  }

  const firstUrl = new URL(urls[0]);
  const key = settings.indexNowKey || crypto.randomBytes(16).toString("hex");
  const keyLocation = `${firstUrl.origin}/${key}.txt`;

  const response = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: firstUrl.hostname,
      key,
      keyLocation,
      urlList: urls.slice(0, 100),
    }),
  });

  return {
    submittedCount: urls.length,
    status: response.status,
    ok: response.ok || response.status === 202,
  };
};

// ---------------------------------------------------------------------------
// 8. PUBLIC STOREFRONT BUNDLES (FOR TEMPLATES, BLOG, DOCS, PAGES, SITEMAP)
// ---------------------------------------------------------------------------

export const getPublicStorefrontBundle = async (params: {
  host?: string;
  academySlug?: string;
}) => {
  const owner = await resolvePublicTenantOwner(params);
  const ownerId = new mongoose.Types.ObjectId(owner._id);

  const [settings, courses, recentBlogs, docs, redirects] = await Promise.all([
    getOrCreateSiteSettings(ownerId),
    Course.find({ instructorId: ownerId, isPublished: true })
      .select(
        "-modules.lessons.videoUrl -modules.lessons.textContent -modules.lessons.attachments"
      )
      .sort({ createdAt: -1 })
      .lean(),
    TenantBlogPost.find(buildPublishedBlogQuery(ownerId))
      .select(
        "slug title excerpt category authorName authorRole authorAvatar publishedAt readingTimeMinutes featuredImage targetKeyword"
      )
      .sort({ publishedAt: -1 })
      .limit(6)
      .lean(),
    TenantDocArticle.find({ ownerId, status: "published" })
      .select("slug category order title summary readingTimeMinutes updatedAt")
      .sort({ category: 1, order: 1 })
      .limit(20)
      .lean(),
    TenantRedirect.find({ ownerId, isActive: true })
      .select("fromPath toPath statusCode")
      .lean(),
  ]);

  return {
    academy: owner,
    settings,
    courses,
    recentBlogs,
    docs,
    redirects,
  };
};

export const getPublicBlogList = async (params: {
  host?: string;
  academySlug?: string;
  category?: string;
  search?: string;
}) => {
  const owner = await resolvePublicTenantOwner(params);
  const ownerId = new mongoose.Types.ObjectId(owner._id);

  const query: Record<string, unknown> = buildPublishedBlogQuery(ownerId);
  if (params.category && params.category !== "all") {
    query.category = params.category;
  }
  if (params.search && params.search.trim()) {
    const escaped = params.search
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$and = [
      {
        $or: [
          { title: { $regex: escaped, $options: "i" } },
          { excerpt: { $regex: escaped, $options: "i" } },
          { targetKeyword: { $regex: escaped, $options: "i" } },
        ],
      },
    ];
  }

  const [settings, posts] = await Promise.all([
    getOrCreateSiteSettings(ownerId),
    TenantBlogPost.find(query)
      .select(
        "slug title excerpt category authorName authorRole authorAvatar publishedAt readingTimeMinutes featuredImage targetKeyword"
      )
      .sort({ publishedAt: -1 })
      .lean(),
  ]);

  return { academy: owner, settings, posts };
};

export const getPublicBlogDetail = async (params: {
  host?: string;
  academySlug?: string;
  slug: string;
}) => {
  const owner = await resolvePublicTenantOwner(params);
  const ownerId = new mongoose.Types.ObjectId(owner._id);

  const [settings, post] = await Promise.all([
    getOrCreateSiteSettings(ownerId),
    TenantBlogPost.findOne({
      ...buildPublishedBlogQuery(ownerId),
      slug: params.slug.toLowerCase().trim(),
    }).lean(),
  ]);

  if (!post) {
    throw new AppError("Blog article not found", 404);
  }

  return { academy: owner, settings, post };
};

export const getPublicDocList = async (params: {
  host?: string;
  academySlug?: string;
}) => {
  const owner = await resolvePublicTenantOwner(params);
  const ownerId = new mongoose.Types.ObjectId(owner._id);

  const [settings, docs] = await Promise.all([
    getOrCreateSiteSettings(ownerId),
    TenantDocArticle.find({ ownerId, status: "published" })
      .sort({ category: 1, order: 1 })
      .lean(),
  ]);

  return { academy: owner, settings, docs };
};

export const getPublicDocDetail = async (params: {
  host?: string;
  academySlug?: string;
  slug: string;
}) => {
  const owner = await resolvePublicTenantOwner(params);
  const ownerId = new mongoose.Types.ObjectId(owner._id);

  const [settings, doc] = await Promise.all([
    getOrCreateSiteSettings(ownerId),
    TenantDocArticle.findOne({
      ownerId,
      status: "published",
      slug: params.slug.toLowerCase().trim(),
    }).lean(),
  ]);

  if (!doc) {
    throw new AppError("Documentation article not found", 404);
  }

  return { academy: owner, settings, doc };
};

export const getPublicPageDetail = async (params: {
  host?: string;
  academySlug?: string;
  slug: string;
}) => {
  const owner = await resolvePublicTenantOwner(params);
  const ownerId = new mongoose.Types.ObjectId(owner._id);

  const [settings, page] = await Promise.all([
    getOrCreateSiteSettings(ownerId),
    TenantPage.findOne({
      ownerId,
      status: "published",
      slug: params.slug.toLowerCase().trim(),
    }).lean(),
  ]);

  if (!page) {
    throw new AppError("Page not found", 404);
  }

  return { academy: owner, settings, page };
};

export const getPublicSitemapData = async (params: {
  host?: string;
  academySlug?: string;
}) => {
  const owner = await resolvePublicTenantOwner(params);
  const ownerId = new mongoose.Types.ObjectId(owner._id);

  const [settings, courses, blogs, docs, pages] = await Promise.all([
    getOrCreateSiteSettings(ownerId),
    Course.find({ instructorId: ownerId, isPublished: true })
      .select("_id slug updatedAt")
      .lean(),
    TenantBlogPost.find({
      ...buildPublishedBlogQuery(ownerId),
      noIndex: { $ne: true },
    })
      .select("slug updatedAt publishedAt")
      .lean(),
    TenantDocArticle.find({
      ownerId,
      status: "published",
      noIndex: { $ne: true },
    })
      .select("slug updatedAt")
      .lean(),
    TenantPage.find({
      ownerId,
      status: "published",
      noIndex: { $ne: true },
    })
      .select("slug updatedAt")
      .lean(),
  ]);

  return {
    allowIndexing: settings.allowIndexing,
    allowFollow: settings.allowFollow,
    courses,
    blogs,
    docs,
    pages,
  };
};
