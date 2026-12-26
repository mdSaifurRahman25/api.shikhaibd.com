import mongoose, { Schema, type Document, type Types } from "mongoose";
import type {
  HomepageBlockItem,
  HomepageHeroConfig,
  HomepageSectionsConfig,
  HomepageSidebarConfig,
  NavLinkItem,
  TenantTemplateId,
  ThemeOverridesConfig,
} from "../../types/cms.types.js";

export interface ITenantSiteSetting extends Document {
  ownerId: Types.ObjectId;
  templateId: TenantTemplateId;
  themeOverrides: ThemeOverridesConfig;
  siteName: string;
  siteTagline: string;
  logoUrl: string;
  faviconUrl: string;
  hero: HomepageHeroConfig;
  sections: HomepageSectionsConfig;
  homepageBlocks: HomepageBlockItem[];
  sidebarConfig: HomepageSidebarConfig;
  headerNavLinks: NavLinkItem[];
  footerDescription: string;
  footerCopyright: string;
  footerQuickLinks: NavLinkItem[];
  footerResourceLinks: NavLinkItem[];
  defaultTitle: string;
  titleTemplate: string;
  defaultDescription: string;
  defaultKeywords: string[];
  defaultOgImageUrl: string;
  /** Default false so new academies are protected from premature indexing */
  allowIndexing: boolean;
  /** Default false so new academies output noindex, nofollow until ready */
  allowFollow: boolean;
  indexNowKey: string;
  gtmId: string;
  facebookPixelId: string;
  supportEmail: string;
  whatsappNumber: string;
  phoneNumber: string;
  address: string;
  blogCategories: string[];
  docCategories: string[];
  starterBlogsSeeded?: boolean;
  starterDocsSeeded?: boolean;
  starterPagesSeeded?: boolean;
  starterCoursesSeeded?: boolean;
  smtpConfig?: {
    enabled: boolean;
    host?: string;
    port?: number;
    secure?: boolean;
    user?: string;
    passEncrypted?: string;
    fromName?: string;
    fromEmail?: string;
  };
  socialLinks: {
    youtube?: string;
    facebook?: string;
    linkedin?: string;
    instagram?: string;
    twitter?: string;
    telegram?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const navLinkSchema = new Schema<NavLinkItem>(
  {
    label: { type: String, required: true, trim: true, maxlength: 60 },
    href: { type: String, required: true, trim: true, maxlength: 300 },
    isExternal: { type: Boolean, default: false },
  },
  { _id: false }
);

const tenantSiteSettingSchema = new Schema<ITenantSiteSetting>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    templateId: {
      type: String,
      enum: [
        "editorial-emerald",
        "indigo-horizon",
        "creator-pulse",
        "classic-institution",
        "coaching-hub",
      ],
      default: "editorial-emerald",
    },
    themeOverrides: {
      primaryColor: { type: String, trim: true, default: "" },
      accentColor: { type: String, trim: true, default: "" },
    },
    siteName: { type: String, trim: true, default: "" },
    siteTagline: { type: String, trim: true, default: "" },
    logoUrl: { type: String, trim: true, default: "" },
    faviconUrl: { type: String, trim: true, default: "" },
    hero: {
      badge: { type: String, trim: true, default: "" },
      headline: { type: String, trim: true, default: "" },
      subheadline: { type: String, trim: true, default: "" },
      primaryCtaLabel: { type: String, trim: true, default: "Explore Courses" },
      primaryCtaHref: { type: String, trim: true, default: "/courses" },
      secondaryCtaLabel: { type: String, trim: true, default: "Read Docs" },
      secondaryCtaHref: { type: String, trim: true, default: "/docs" },
      heroImageUrl: { type: String, trim: true, default: "" },
    },
    sections: {
      showHero: { type: Boolean, default: true },
      showStats: { type: Boolean, default: true },
      showCourses: { type: Boolean, default: true },
      showFeatures: { type: Boolean, default: true },
      showTestimonials: { type: Boolean, default: true },
      showBlog: { type: Boolean, default: true },
      showFaq: { type: Boolean, default: true },
      showCta: { type: Boolean, default: true },
    },
    homepageBlocks: {
      type: Schema.Types.Mixed,
      default: [],
    },
    sidebarConfig: {
      enabled: { type: Boolean, default: false },
      position: { type: String, enum: ["left", "right"], default: "right" },
      showNoticeBoard: { type: Boolean, default: true },
      showRecentPosts: { type: Boolean, default: true },
      showQuickContact: { type: Boolean, default: true },
      notices: { type: Schema.Types.Mixed, default: [] },
    },
    headerNavLinks: {
      type: [navLinkSchema],
      default: [
        { label: "Home", href: "/" },
        { label: "Courses", href: "/courses" },
        { label: "Blog", href: "/blog" },
        { label: "Docs", href: "/docs" },
        { label: "About", href: "/about" },
        { label: "Contact", href: "/contact" },
      ],
    },
    footerDescription: { type: String, trim: true, default: "" },
    footerCopyright: { type: String, trim: true, default: "" },
    footerQuickLinks: {
      type: [navLinkSchema],
      default: [
        { label: "Courses", href: "/courses" },
        { label: "Blog", href: "/blog" },
        { label: "Docs", href: "/docs" },
        { label: "About Us", href: "/about" },
      ],
    },
    footerResourceLinks: {
      type: [navLinkSchema],
      default: [
        { label: "How It Works", href: "/how-it-works" },
        { label: "Privacy Policy", href: "/privacy-policy" },
        { label: "Terms & Conditions", href: "/terms" },
        { label: "Refund Policy", href: "/refund-policy" },
        { label: "Contact", href: "/contact" },
      ],
    },
    defaultTitle: { type: String, trim: true, default: "" },
    titleTemplate: { type: String, trim: true, default: "%s" },
    defaultDescription: { type: String, trim: true, default: "" },
    defaultKeywords: { type: [String], default: [] },
    defaultOgImageUrl: { type: String, trim: true, default: "" },
    allowIndexing: { type: Boolean, default: false },
    allowFollow: { type: Boolean, default: false },
    indexNowKey: { type: String, trim: true, default: "" },
    gtmId: { type: String, trim: true, default: "" },
    facebookPixelId: { type: String, trim: true, default: "" },
    supportEmail: { type: String, trim: true, default: "" },
    whatsappNumber: { type: String, trim: true, default: "" },
    phoneNumber: { type: String, trim: true, default: "" },
    address: { type: String, trim: true, default: "" },
    blogCategories: {
      type: [String],
      default: ["Guides & Tutorials", "Study Tips", "Career & Skills", "Updates"],
    },
    docCategories: {
      type: [String],
      default: ["Getting Started", "Enrollment & Payments", "Student Guide"],
    },
    starterBlogsSeeded: { type: Boolean, default: false },
    starterDocsSeeded: { type: Boolean, default: false },
    starterPagesSeeded: { type: Boolean, default: false },
    starterCoursesSeeded: { type: Boolean, default: false },
    smtpConfig: {
      enabled: { type: Boolean, default: false },
      host: { type: String, trim: true, default: "" },
      port: { type: Number, default: 587 },
      secure: { type: Boolean, default: false },
      user: { type: String, trim: true, default: "" },
      passEncrypted: { type: String, default: "" },
      fromName: { type: String, trim: true, default: "" },
      fromEmail: { type: String, trim: true, default: "" },
    },
    socialLinks: {
      youtube: { type: String, trim: true, default: "" },
      facebook: { type: String, trim: true, default: "" },
      linkedin: { type: String, trim: true, default: "" },
      instagram: { type: String, trim: true, default: "" },
      twitter: { type: String, trim: true, default: "" },
      telegram: { type: String, trim: true, default: "" },
    },
  },
  {
    collection: "tenant_site_settings",
    timestamps: true,
  }
);

export const TenantSiteSetting = mongoose.model<ITenantSiteSetting>(
  "TenantSiteSetting",
  tenantSiteSettingSchema
);
