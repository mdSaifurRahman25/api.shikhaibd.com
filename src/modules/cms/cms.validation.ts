import { z } from "zod";

const TEMPLATE_IDS = [
  "editorial-emerald",
  "indigo-horizon",
  "creator-pulse",
  "classic-institution",
  "coaching-hub",
] as const;

const navLinkSchema = z.object({
  label: z.string().trim().min(1).max(60),
  href: z.string().trim().min(1).max(300),
  isExternal: z.boolean().optional(),
});

export const updateSiteSettingsSchema = z.object({
  body: z.object({
    templateId: z.enum(TEMPLATE_IDS).optional(),
    themeOverrides: z
      .object({
        primaryColor: z.string().trim().max(30).optional(),
        accentColor: z.string().trim().max(30).optional(),
      })
      .optional(),
    siteName: z.string().trim().max(120).optional(),
    siteTagline: z.string().trim().max(240).optional(),
    logoUrl: z.string().trim().max(500).optional(),
    faviconUrl: z.string().trim().max(500).optional(),
    hero: z
      .object({
        badge: z.string().trim().max(120).optional(),
        headline: z.string().trim().max(220).optional(),
        subheadline: z.string().trim().max(500).optional(),
        primaryCtaLabel: z.string().trim().max(60).optional(),
        primaryCtaHref: z.string().trim().max(300).optional(),
        secondaryCtaLabel: z.string().trim().max(60).optional(),
        secondaryCtaHref: z.string().trim().max(300).optional(),
        heroImageUrl: z.string().trim().max(500).optional(),
      })
      .optional(),
    sections: z
      .object({
        showHero: z.boolean().optional(),
        showStats: z.boolean().optional(),
        showCourses: z.boolean().optional(),
        showFeatures: z.boolean().optional(),
        showTestimonials: z.boolean().optional(),
        showBlog: z.boolean().optional(),
        showFaq: z.boolean().optional(),
        showCta: z.boolean().optional(),
      })
      .optional(),
    homepageBlocks: z.array(z.any()).max(30).optional(),
    sidebarConfig: z
      .object({
        enabled: z.boolean().optional(),
        position: z.enum(["left", "right"]).optional(),
        showNoticeBoard: z.boolean().optional(),
        showRecentPosts: z.boolean().optional(),
        showQuickContact: z.boolean().optional(),
        notices: z
          .array(
            z.object({
              title: z.string().trim().min(1).max(200),
              date: z.string().trim().max(40).optional(),
              href: z.string().trim().max(300).optional(),
            })
          )
          .max(20)
          .optional(),
      })
      .optional(),
    headerNavLinks: z.array(navLinkSchema).max(10).optional(),
    footerDescription: z.string().trim().max(500).optional(),
    footerCopyright: z.string().trim().max(160).optional(),
    footerQuickLinks: z.array(navLinkSchema).max(10).optional(),
    footerResourceLinks: z.array(navLinkSchema).max(10).optional(),
    defaultTitle: z.string().trim().max(160).optional(),
    titleTemplate: z.string().trim().max(100).optional(),
    defaultDescription: z.string().trim().max(320).optional(),
    defaultKeywords: z.array(z.string().trim().max(60)).max(25).optional(),
    defaultOgImageUrl: z.string().trim().max(500).optional(),
    allowIndexing: z.boolean().optional(),
    allowFollow: z.boolean().optional(),
    indexNowKey: z.string().trim().max(128).optional(),
    gtmId: z.string().trim().max(40).optional(),
    facebookPixelId: z.string().trim().max(40).optional(),
    supportEmail: z.string().trim().max(120).optional(),
    whatsappNumber: z.string().trim().max(40).optional(),
    phoneNumber: z.string().trim().max(40).optional(),
    address: z.string().trim().max(300).optional(),
    blogCategories: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    docCategories: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    smtpConfig: z
      .object({
        enabled: z.boolean().optional(),
        host: z.string().trim().max(200).optional(),
        port: z.number().int().min(1).max(65535).optional(),
        secure: z.boolean().optional(),
        user: z.string().trim().max(200).optional(),
        pass: z.string().max(300).optional(),
        fromName: z.string().trim().max(120).optional(),
        fromEmail: z.string().trim().max(160).optional(),
      })
      .optional(),
    socialLinks: z
      .object({
        youtube: z.string().trim().max(300).optional(),
        facebook: z.string().trim().max(300).optional(),
        linkedin: z.string().trim().max(300).optional(),
        instagram: z.string().trim().max(300).optional(),
        twitter: z.string().trim().max(300).optional(),
        telegram: z.string().trim().max(300).optional(),
      })
      .optional(),
  }),
});

export const upsertBlogPostSchema = z.object({
  body: z.object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(140)
      .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens only"),
    title: z.string().trim().min(5).max(200),
    excerpt: z.string().trim().min(10).max(500),
    category: z.string().trim().min(2).max(80).default("Guides & Tutorials"),
    authorName: z.string().trim().min(2).max(100).optional(),
    authorRole: z.string().trim().max(100).optional(),
    authorAvatar: z.string().trim().max(500).optional(),
    status: z.enum(["draft", "scheduled", "published"]).default("draft"),
    publishedAt: z.string().optional(),
    scheduledAt: z.string().nullable().optional(),
    targetKeyword: z.string().trim().max(120).optional(),
    keywords: z.array(z.string().trim().max(80)).max(25).optional(),
    seoTitle: z.string().trim().max(160).optional(),
    seoDescription: z.string().trim().max(320).optional(),
    canonicalUrl: z.string().trim().max(500).optional(),
    noIndex: z.boolean().optional(),
    noFollow: z.boolean().optional(),
    featuredImage: z
      .object({
        url: z.string().trim().max(500).optional(),
        alt: z.string().trim().max(200).optional(),
        caption: z.string().trim().max(240).optional(),
      })
      .optional(),
    keyTakeaways: z.array(z.string().trim().max(300)).max(10).optional(),
    sections: z.array(z.any()).optional(),
    faqs: z
      .array(
        z.object({
          question: z.string().trim().min(3).max(240),
          answer: z.string().trim().min(3).max(1000),
        })
      )
      .max(20)
      .optional(),
  }),
});

export const upsertDocArticleSchema = z.object({
  body: z.object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(140)
      .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens only"),
    category: z.string().trim().min(2).max(80).default("Getting Started"),
    order: z.number().int().min(0).max(999).optional(),
    title: z.string().trim().min(3).max(200),
    summary: z.string().trim().min(5).max(500),
    status: z.enum(["draft", "published"]).default("published"),
    seoTitle: z.string().trim().max(160).optional(),
    seoDescription: z.string().trim().max(320).optional(),
    noIndex: z.boolean().optional(),
    noFollow: z.boolean().optional(),
    sections: z.array(z.any()).optional(),
  }),
});

const RESERVED_PAGE_SLUGS = new Set([
  "login",
  "register",
  "dashboard",
  "admin",
  "portal",
  "desk",
  "courses",
  "blog",
  "docs",
  "about",
  "contact",
  "checkout",
  "learn",
  "pricing",
  "profile",
  "studio",
  "api",
  "payment",
  "auth",
  "academy",
  "verify-email",
  "forgot-password",
  "robots.txt",
  "sitemap.xml",
]);

export const upsertTenantPageSchema = z.object({
  body: z.object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(140)
      .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens only")
      .refine(
        (v) => !RESERVED_PAGE_SLUGS.has(v.toLowerCase()),
        "This slug is reserved by the system. Please choose a different URL slug."
      ),
    title: z.string().trim().min(2).max(180),
    subtitle: z.string().trim().max(300).optional(),
    content: z.string().min(1),
    status: z.enum(["draft", "published"]).default("published"),
    seoTitle: z.string().trim().max(160).optional(),
    seoDescription: z.string().trim().max(320).optional(),
    canonicalUrl: z.string().trim().max(500).optional(),
    noIndex: z.boolean().optional(),
    noFollow: z.boolean().optional(),
  }),
});

export const createRedirectSchema = z.object({
  body: z.object({
    fromPath: z
      .string()
      .trim()
      .min(2)
      .max(250)
      .refine((v) => v.startsWith("/"), "fromPath must start with /"),
    toPath: z.string().trim().min(1).max(500),
    statusCode: z.union([z.literal(301), z.literal(302)]).default(301),
    isActive: z.boolean().optional(),
  }),
});

export const submitPublicLeadSchema = z.object({
  body: z.object({
    host: z.string().trim().min(2).max(200).optional(),
    academySlug: z.string().trim().min(2).max(100).optional(),
    type: z.enum(["contact", "newsletter"]),
    name: z.string().trim().max(120).optional(),
    email: z.string().trim().email().max(160),
    phone: z.string().trim().max(40).optional(),
    subject: z.string().trim().max(200).optional(),
    message: z.string().trim().max(2000).optional(),
    sourcePath: z.string().trim().max(200).optional(),
    /** Honeypot field: must remain empty */
    company: z.string().max(100).optional(),
  }),
});

export const updateLeadStatusSchema = z.object({
  body: z.object({
    status: z.enum(["new", "read", "replied", "archived"]),
  }),
});

export const replyLeadSchema = z.object({
  body: z.object({
    subject: z.string().trim().min(2).max(200).optional(),
    replyMessage: z.string().trim().min(2).max(4000),
  }),
});

export const testSmtpSchema = z.object({
  body: z.object({
    toEmail: z.string().trim().email().max(160),
  }),
});
