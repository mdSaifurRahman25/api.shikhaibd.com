import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  cacheDeleteKey,
  cacheGetJson,
  cacheSetJson,
} from "../../config/redis.js";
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

  await cacheDeleteKey(`storefront:owner:${ownerId.toString()}`);

  return updated
    ? sanitizeSiteSettings(updated as unknown as Record<string, unknown>)
    : null;
};

// ---------------------------------------------------------------------------
// 2. BLOG POSTS (DRAFT / SCHEDULED / PUBLISHED)
// ---------------------------------------------------------------------------

const buildStarterArticles = (
  ownerId: mongoose.Types.ObjectId,
  academyName: string,
  authorName: string
) => [
  {
    ownerId,
    slug: "how-to-build-a-consistent-daily-study-routine",
    title: "How to Build a Consistent Daily Study Routine That Actually Works",
    excerpt:
      "Discover a practical 4-step daily study routine designed for busy students to retain more knowledge in less time without burnout.",
    category: "Study Tips",
    authorName,
    authorRole: "Lead Instructor",
    status: "published" as const,
    publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5),
    readingTimeMinutes: 5,
    targetKeyword: "daily study routine",
    keywords: ["daily study routine", "study tips", "exam preparation"],
    featuredImage: {
      url: "/media/courses/physics-cover.svg",
      alt: "Daily study routine guide for online learners",
    },
    keyTakeaways: [
      "Study in focused 45-minute blocks followed by 10-minute breaks.",
      "Review key notes within 24 hours to lock concepts into long-term memory.",
      "Use weekly practice tests to identify weak chapters early.",
    ],
    sections: [
      {
        id: "s1",
        heading: "Why Most Study Schedules Fail Within One Week",
        paragraphs: [
          "Most students create overly ambitious schedules that leave zero room for rest or unexpected tasks. When they miss a single session, they abandon the entire routine.",
          `At ${academyName}, we recommend starting with a sustainable 2-hour daily study routine built around active recall and guided video lessons.`,
        ],
      },
      {
        id: "s2",
        heading: "The 3-Block Daily Study Framework",
        paragraphs: [
          "Divide your study time into three clear blocks: 45 minutes of concept learning, 45 minutes of hands-on problem solving, and 30 minutes of quick revision before sleep.",
        ],
        bullets: [
          "Block 1: Watch recorded or live lessons and write summary notes in your own words.",
          "Block 2: Solve practice questions without looking at the solution first.",
          "Block 3: Review mistakes and ask your AI Study Tutor to clarify tricky concepts.",
        ],
      },
    ],
    faqs: [
      {
        question: "How many hours should a student study per day?",
        answer:
          "Two to four focused, distraction-free hours every day consistently outperform 10-hour cramming sessions before exams.",
      },
    ],
  },
  {
    ownerId,
    slug: "speak-english-confidently-at-home-30-day-plan",
    title: "How to Speak English Confidently at Home: A 30-Day Practice Plan",
    excerpt:
      "Step-by-step daily speaking habits, shadowing drills, and practical exercises to overcome hesitation and speak fluent English from home.",
    category: "Guides & Tutorials",
    authorName,
    authorRole: "Lead Instructor",
    status: "published" as const,
    publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 4),
    readingTimeMinutes: 6,
    targetKeyword: "speak english confidently at home",
    keywords: ["spoken english", "english speaking practice", "fluency tips"],
    featuredImage: {
      url: "/media/courses/english-cover.svg",
      alt: "Speak English confidently at home 30-day plan",
    },
    keyTakeaways: [
      "Practice speaking out loud for 15 minutes daily using shadowing.",
      "Think in simple, direct English sentences rather than translating word-for-word.",
      "Record 2-minute voice notes every evening to track pronunciation progress.",
    ],
    sections: [
      {
        id: "s1",
        heading: "Stop Memorizing Grammar Rules Before You Speak",
        paragraphs: [
          "Fluency comes from speaking practice, not passive reading. Even if you know hundreds of grammar rules, hesitation happens when your brain is not trained to form sentences out loud.",
        ],
      },
      {
        id: "s2",
        heading: "Your 15-Minute Daily Speaking Drill",
        paragraphs: [
          "Pick one short topic every morning—such as your daily routine or a recent book—and speak continuously for 3 minutes without stopping to self-correct.",
        ],
      },
    ],
    faqs: [
      {
        question: "Can I improve my spoken English without a speaking partner?",
        answer:
          "Yes! Shadowing native audio, recording daily voice diaries, and practicing structured prompts with an AI Study Tutor build strong fluency at home.",
      },
    ],
  },
  {
    ownerId,
    slug: "top-exam-preparation-mistakes-and-how-to-avoid-them",
    title: "Top 7 Exam Preparation Mistakes Students Make (and How to Fix Them)",
    excerpt:
      "Avoid passive re-reading, skipped mock tests, and last-minute cramming with proven exam strategies used by top achievers.",
    category: "Study Tips",
    authorName,
    authorRole: "Lead Instructor",
    status: "published" as const,
    publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3),
    readingTimeMinutes: 5,
    targetKeyword: "exam preparation mistakes",
    keywords: ["exam preparation", "mock test strategy", "academic success"],
    featuredImage: {
      url: "/media/courses/math-cover.svg",
      alt: "Exam preparation mistakes and math problem solving guide",
    },
    keyTakeaways: [
      "Active testing beats passive highlighting by over 2x in memory retention.",
      "Always simulate real exam timing during weekly model tests.",
    ],
    sections: [
      {
        id: "s1",
        heading: "Why Passive Reading Creates False Confidence",
        paragraphs: [
          "Highlighting textbooks feels productive, but recognition is not recall. Top performers close the book and write down formulas, diagrams, and definitions from memory.",
        ],
      },
      {
        id: "s2",
        heading: "Maintain an Error Notebook",
        paragraphs: [
          "Every time you miss a question in a mock test, log the mistake and the exact reason in a dedicated Error Notebook. Review it every Friday before your next assessment.",
        ],
      },
    ],
    faqs: [
      {
        question: "When should I start taking full-length mock tests?",
        answer:
          "Start taking chapter-wise quizzes immediately and begin full-length timed mock tests at least 6 to 8 weeks before your final exam.",
      },
    ],
  },
  {
    ownerId,
    slug: "smart-note-taking-techniques-for-online-courses",
    title: "Smart Note-Taking Techniques for Online Video Courses",
    excerpt:
      "Learn how to take concise, searchable study notes while watching online classes so revision takes minutes instead of hours.",
    category: "Guides & Tutorials",
    authorName,
    authorRole: "Lead Instructor",
    status: "published" as const,
    publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2),
    readingTimeMinutes: 4,
    targetKeyword: "note taking for online courses",
    keywords: ["note taking", "online learning", "revision tips"],
    featuredImage: {
      url: "/media/courses/chemistry-cover.svg",
      alt: "Smart note taking guide for online video courses",
    },
    keyTakeaways: [
      "Pause the video at key concepts instead of transcribing every word.",
      "Summarize each lesson in 3 bullet points immediately after watching.",
    ],
    sections: [
      {
        id: "s1",
        heading: "The Cornell Method Adapted for Video Lessons",
        paragraphs: [
          "Divide your page into three zones: key questions on the left, main concepts on the right, and a 3-line summary at the bottom. This turns every page into a ready-made revision sheet.",
        ],
      },
    ],
    faqs: [
      {
        question: "Should I write notes on paper or digitally?",
        answer:
          "Both work well—handwriting improves initial memory encoding, while digital notes are faster to search before exams.",
      },
    ],
  },
  {
    ownerId,
    slug: "how-to-enroll-and-get-verified-certificates-online",
    title: `Complete Guide: Getting Started with Courses & Certificates at ${academyName}`,
    excerpt:
      "Everything new learners need to know about enrolling via bKash/Nagad/Cards, tracking progress, and downloading verified PDF certificates.",
    category: "Updates",
    authorName,
    authorRole: "Lead Instructor",
    status: "published" as const,
    publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 24),
    readingTimeMinutes: 4,
    targetKeyword: "online course enrollment guide",
    keywords: ["online courses", "verified certificate", "student portal"],
    featuredImage: {
      url: "/media/courses/general-cover.svg",
      alt: `${academyName} online course enrollment and certificate guide`,
    },
    keyTakeaways: [
      "Instant enrollment confirmation with bKash, Nagad, Rocket, and local cards.",
      "Track lesson completion and download verified PDF certificates from your Student Portal.",
    ],
    sections: [
      {
        id: "s1",
        heading: "3 Steps to Start Learning Today",
        paragraphs: [
          `Browse the ${academyName} course catalog, create your free student account, and complete secure checkout for immediate access to all video lessons and resources.`,
        ],
      },
      {
        id: "s2",
        heading: "Using Your Student Portal & AI Study Tutor",
        paragraphs: [
          "Inside your Student Portal, you can watch HD lessons on mobile or desktop, read course announcements, and ask the 24/7 AI Study Tutor whenever you need extra help.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I receive my certificate after completing a course?",
        answer:
          "Once you finish all lessons in your enrolled course, your verified PDF certificate becomes instantly downloadable inside the Certificates tab of your Student Portal.",
      },
    ],
  },
];

export const seedStarterBlogPosts = async (
  ownerId: mongoose.Types.ObjectId,
  force = false
) => {
  const settings = await getRawSiteSettings(ownerId);
  const existingCount = await TenantBlogPost.countDocuments({ ownerId });

  if (!force && (settings.starterBlogsSeeded || existingCount > 0)) {
    return { seeded: 0, skipped: true };
  }

  const owner = await User.findById(ownerId)
    .select("name academyName")
    .lean();
  const academyName =
    settings.siteName || owner?.academyName || owner?.name || "Our Academy";
  const authorName = owner?.name || "Lead Instructor";

  const starters = buildStarterArticles(ownerId, academyName, authorName);
  let inserted = 0;

  for (const article of starters) {
    const exists = await TenantBlogPost.exists({
      ownerId,
      slug: article.slug,
    });
    if (!exists) {
      await TenantBlogPost.create(article);
      inserted += 1;
    }
  }

  await TenantSiteSetting.updateOne(
    { ownerId },
    { $set: { starterBlogsSeeded: true } }
  );

  return { seeded: inserted, skipped: false };
};

export const listOwnerBlogPosts = async (
  ownerId: mongoose.Types.ObjectId,
  status?: string
) => {
  // Auto-seed 5 starter articles once for brand-new academies with 0 posts
  await seedStarterBlogPosts(ownerId, false);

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

const buildStarterDocs = (
  ownerId: mongoose.Types.ObjectId,
  academyName: string
) => [
  {
    ownerId,
    slug: "how-to-create-account-and-enroll",
    category: "Getting Started",
    order: 1,
    title: `How to Create an Account & Enroll at ${academyName}`,
    summary:
      "Step-by-step instructions for creating your student account, choosing a course, and starting your first lesson.",
    status: "published" as const,
    readingTimeMinutes: 3,
    sections: [
      {
        id: "d1-s1",
        heading: "Step 1: Create Your Free Student Account",
        body: `Click the "Sign Up" button at the top right of ${academyName}. Register with your email address or Google account in less than 30 seconds.`,
      },
      {
        id: "d1-s2",
        heading: "Step 2: Choose a Course & Enroll",
        body: "Visit the Courses page, inspect the curriculum and free preview lessons, then click Enroll & Pay Now to unlock full access immediately.",
      },
    ],
  },
  {
    ownerId,
    slug: "payment-methods-and-instant-invoice-guide",
    category: "Enrollment & Payments",
    order: 2,
    title: "Payment Methods, Instant Access & Invoice Guide",
    summary:
      "Learn how local Bangladeshi payment methods (bKash, Nagad, Rocket, Cards) work and where to download your official PDF invoice.",
    status: "published" as const,
    readingTimeMinutes: 3,
    sections: [
      {
        id: "d2-s1",
        heading: "Supported Payment Methods",
        body: "All enrollments are verified automatically on the server via SSLCommerz and EPS—supporting bKash, Nagad, Rocket, Visa, Mastercard, and local bank cards.",
      },
      {
        id: "d2-s2",
        heading: "Automatic Email & PDF Invoice",
        body: "Right after payment confirmation, your course unlocks instantly in your Student Portal and a copy of your payment invoice is emailed to your registered address.",
      },
    ],
  },
  {
    ownerId,
    slug: "student-portal-ai-tutor-and-certificates",
    category: "Student Guide",
    order: 3,
    title: "Student Portal, AI Study Tutor & Certificate Verification",
    summary:
      "Make the most of your learning dashboard, 24/7 AI Study Tutor, course announcements, and downloadable completion certificates.",
    status: "published" as const,
    readingTimeMinutes: 4,
    sections: [
      {
        id: "d3-s1",
        heading: "Using the 24/7 AI Study Tutor",
        body: `Inside your Student Portal, open the AI Study Tutor widget anytime to ask subject questions in Bangla or English—answers are tailored to ${academyName}'s syllabus.`,
      },
      {
        id: "d3-s2",
        heading: "Downloading Your Verified Certificate",
        body: "Once you mark all lessons complete in an enrolled course, navigate to the Certificates tab in your Student Portal to download your official PDF certificate.",
      },
    ],
  },
];

export const seedStarterDocs = async (
  ownerId: mongoose.Types.ObjectId,
  force = false
) => {
  const settings = await getRawSiteSettings(ownerId);
  const existingCount = await TenantDocArticle.countDocuments({ ownerId });

  if (!force && (settings.starterDocsSeeded || existingCount > 0)) {
    return { seeded: 0, skipped: true };
  }

  const owner = await User.findById(ownerId).select("name academyName").lean();
  const academyName =
    settings.siteName || owner?.academyName || owner?.name || "Our Academy";

  const starters = buildStarterDocs(ownerId, academyName);
  let inserted = 0;
  for (const doc of starters) {
    const exists = await TenantDocArticle.exists({ ownerId, slug: doc.slug });
    if (!exists) {
      await TenantDocArticle.create(doc);
      inserted += 1;
    }
  }

  await TenantSiteSetting.updateOne(
    { ownerId },
    { $set: { starterDocsSeeded: true } }
  );

  return { seeded: inserted, skipped: false };
};

export const listOwnerDocs = async (ownerId: mongoose.Types.ObjectId) => {
  await seedStarterDocs(ownerId, false);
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

const buildStarterPages = (
  ownerId: mongoose.Types.ObjectId,
  academyName: string,
  supportEmail: string
) => [
  {
    ownerId,
    slug: "how-it-works",
    title: `How ${academyName} Works`,
    subtitle: "From choosing your course to earning your verified certificate in 3 simple steps.",
    status: "published" as const,
    isSystemPage: true,
    content: `1. Browse Courses & Preview Free Lessons\nExplore our structured course catalog and watch free preview lessons before enrolling.\n\n2. Instant Enrollment via Local Payments\nCreate your free student account and complete secure checkout using bKash, Nagad, Rocket, or local bank cards. Course access unlocks automatically right after payment confirmation.\n\n3. Learn, Practice & Earn Your Certificate\nWatch HD lessons on mobile or desktop, ask questions anytime using your 24/7 AI Study Tutor, and download your verified PDF certificate upon completion.`,
  },
  {
    ownerId,
    slug: "privacy-policy",
    title: "Privacy Policy",
    subtitle: `How ${academyName} collects, uses, and protects your personal information.`,
    status: "published" as const,
    isSystemPage: true,
    content: `At ${academyName}, we respect your privacy and are committed to protecting your personal data.\n\nInformation We Collect\nWe collect only the information required to create your student account, verify course enrollments, deliver invoices, and issue certificates (such as your name, email address, phone number, and course progress).\n\nData Security\nAll authentication sessions and payment verifications are processed over encrypted HTTPS connections. We never sell or rent student data to third parties.\n\nContact Us\nFor any privacy or data deletion requests, please email ${supportEmail || "our support team via the Contact page"}.`,
  },
  {
    ownerId,
    slug: "terms",
    title: "Terms & Conditions",
    subtitle: `Terms of service governing enrollment and platform use at ${academyName}.`,
    status: "published" as const,
    isSystemPage: true,
    content: `By creating an account or enrolling in a course at ${academyName}, you agree to these Terms & Conditions.\n\nCourse Access & License\nEach paid enrollment grants a personal, non-transferable license for the enrolled student to access course videos, notes, and resources. Sharing account credentials or redistributing paid lessons is strictly prohibited.\n\nAccount Responsibility\nStudents are responsible for keeping their login credentials secure and providing accurate information for certificates and invoices.\n\nUpdates\n${academyName} reserves the right to update course materials and these terms as our programs evolve.`,
  },
  {
    ownerId,
    slug: "refund-policy",
    title: "Refund Policy",
    subtitle: `Clear refund and payment verification guidelines for ${academyName}.`,
    status: "published" as const,
    isSystemPage: true,
    content: `Because digital courses, downloadable notes, and video lessons are unlocked immediately upon verified payment, we encourage all learners to review the course curriculum and free preview lessons before enrolling.\n\nDuplicate or Failed Transactions\nIf your bKash, Nagad, or card was charged twice for the same course or a payment failed to activate your enrollment, contact us with your transaction ID and we will resolve or refund the duplicate charge within 3–5 business days.\n\nSupport Contact\nReach out via our Contact page or email ${supportEmail || "support"} with your registered email and invoice number.`,
  },
];

export const seedStarterPages = async (
  ownerId: mongoose.Types.ObjectId,
  force = false
) => {
  const settings = await getRawSiteSettings(ownerId);
  const existingCount = await TenantPage.countDocuments({ ownerId });

  if (!force && (settings.starterPagesSeeded || existingCount > 0)) {
    return { seeded: 0, skipped: true };
  }

  const owner = await User.findById(ownerId)
    .select("name email academyName")
    .lean();
  const academyName =
    settings.siteName || owner?.academyName || owner?.name || "Our Academy";
  const supportEmail = settings.supportEmail || owner?.email || "";

  const starters = buildStarterPages(ownerId, academyName, supportEmail);
  let inserted = 0;
  for (const p of starters) {
    const exists = await TenantPage.exists({ ownerId, slug: p.slug });
    if (!exists) {
      await TenantPage.create(p);
      inserted += 1;
    }
  }

  await TenantSiteSetting.updateOne(
    { ownerId },
    { $set: { starterPagesSeeded: true } }
  );

  return { seeded: inserted, skipped: false };
};

export const seedStarterCourses = async (
  ownerId: mongoose.Types.ObjectId,
  force = false
) => {
  const settings = await getRawSiteSettings(ownerId);
  const existingCount = await Course.countDocuments({ instructorId: ownerId });

  if (!force && (settings.starterCoursesSeeded || existingCount > 0)) {
    return { seeded: 0, skipped: true };
  }

  const owner = await User.findById(ownerId)
    .select("name academyName academySlug")
    .lean();
  const slugSuffix =
    owner?.academySlug || ownerId.toString().slice(-6).toLowerCase();

  const starterCourses = [
    {
      title: "Spoken English & Communication Mastery",
      slug: `spoken-english-mastery-${slugSuffix}`,
      description:
        "Build fluent speaking confidence, clear pronunciation, and practical everyday conversation skills with structured daily drills.",
      targetAudience: [
        "Students and job seekers looking to speak English fluently without hesitation.",
        "Beginners who know basic grammar but struggle with real-life speaking.",
      ],
      category: "Language",
      level: "beginner" as const,
      price: 1500,
      seatLimit: 100,
      isUnlimitedSeats: true,
      thumbnail: "/media/courses/english-cover.svg",
    },
    {
      title: "Complete Physics Concepts & Problem Solving",
      slug: `physics-concepts-mastery-${slugSuffix}`,
      description:
        "Chapter-by-chapter conceptual classes, visual diagrams, formula sheets, and weekly CQ & MCQ practice sets.",
      targetAudience: [
        "Science students preparing for board exams and competitive tests.",
        "Learners who want crystal-clear conceptual intuition instead of rote memorization.",
      ],
      category: "Science",
      level: "beginner" as const,
      price: 2200,
      seatLimit: 100,
      isUnlimitedSeats: true,
      thumbnail: "/media/courses/physics-cover.svg",
    },
    {
      title: "Higher Mathematics & Analytical Problem Solving",
      slug: `higher-math-intensive-${slugSuffix}`,
      description:
        "High-speed problem solving, calculus & algebra breakdowns, and past question bank analysis for top scores.",
      targetAudience: [
        "Admission and advanced math candidates aiming for top merit positions.",
        "Students wanting faster exam shortcuts and step-by-step worked solutions.",
      ],
      category: "Mathematics",
      level: "advanced" as const,
      price: 3000,
      seatLimit: 80,
      isUnlimitedSeats: false,
      thumbnail: "/media/courses/math-cover.svg",
    },
    {
      title: "Organic & Quantitative Chemistry Lab",
      slug: `chemistry-lab-mastery-${slugSuffix}`,
      description:
        "Complete reaction mechanism maps, stoichiometry problem sets, and chapter-wise model tests.",
      targetAudience: [
        "Intermediate science students struggling with organic reaction mechanisms.",
        "Learners preparing for final board and admission assessments.",
      ],
      category: "Science",
      level: "intermediate" as const,
      price: 2000,
      seatLimit: 100,
      isUnlimitedSeats: true,
      thumbnail: "/media/courses/chemistry-cover.svg",
    },
    {
      title: "Free Orientation & Smart Exam Strategy Guide",
      slug: `free-exam-strategy-guide-${slugSuffix}`,
      description:
        "A completely free starter course covering study schedules, note-taking workflows, and exam hall time management.",
      targetAudience: [
        "New learners exploring our teaching style before enrolling in paid batches.",
        "Any student who wants a structured 30-day revision blueprint.",
      ],
      category: "Orientation",
      level: "beginner" as const,
      price: 0,
      seatLimit: 500,
      isUnlimitedSeats: true,
      thumbnail: "/media/courses/general-cover.svg",
    },
  ];

  let inserted = 0;
  for (const item of starterCourses) {
    const exists = await Course.exists({ slug: item.slug });
    if (!exists) {
      await Course.create({
        ...item,
        instructorId: ownerId,
        academySlug: owner?.academySlug || undefined,
        isPublished: true,
        modules: [
          {
            title: "Module 1: Orientation & Core Foundations",
            order: 1,
            lessons: [
              {
                title: `Welcome to ${item.title}`,
                videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                textContent:
                  "Welcome! Review the syllabus and download your starter study guide.",
                durationMinutes: 12,
                isFreePreview: true,
              },
              {
                title: "Core Concepts & Practical Setup",
                textContent:
                  "Deep dive into foundational concepts and weekly practice goals.",
                durationMinutes: 25,
                isFreePreview: false,
              },
            ],
          },
        ],
      });
      inserted += 1;
    }
  }

  await TenantSiteSetting.updateOne(
    { ownerId },
    { $set: { starterCoursesSeeded: true } }
  );

  return { seeded: inserted, skipped: false };
};

/**
 * Instant Starter Kit Onboarding:
 * Runs once when a new academy claims its subdomain—provisions 5 demo courses,
 * 5 starter SEO blog posts, 3 starter docs, and 4 starter legal/info pages.
 */
export const seedNewAcademyStarterKit = async (
  ownerId: mongoose.Types.ObjectId
) => {
  await Promise.all([
    seedStarterCourses(ownerId, false),
    seedStarterBlogPosts(ownerId, false),
    seedStarterDocs(ownerId, false),
    seedStarterPages(ownerId, false),
  ]);
};

export const listOwnerPages = async (ownerId: mongoose.Types.ObjectId) => {
  await seedStarterPages(ownerId, false);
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
  const cacheKey = `storefront:owner:${ownerId.toString()}`;

  const cached = await cacheGetJson<{
    academy: typeof owner;
    settings: unknown;
    courses: unknown[];
    recentBlogs: unknown[];
    docs: unknown[];
    redirects: unknown[];
  }>(cacheKey);
  if (cached) {
    return cached;
  }

  // Auto-seed starter kit once for brand-new academies
  await Promise.all([
    seedStarterBlogPosts(ownerId, false),
    seedStarterDocs(ownerId, false),
    seedStarterPages(ownerId, false),
  ]);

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

  const bundle = {
    academy: owner,
    settings,
    courses,
    recentBlogs,
    docs,
    redirects,
  };

  await cacheSetJson(cacheKey, bundle, 120);
  return bundle;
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

  await seedStarterDocs(ownerId, false);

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
