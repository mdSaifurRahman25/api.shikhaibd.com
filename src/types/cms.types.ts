export type TenantTemplateId =
  | "editorial-emerald"
  | "indigo-horizon"
  | "creator-pulse"
  | "classic-institution"
  | "coaching-hub";

export type BlogPostStatus = "draft" | "scheduled" | "published";
export type DocArticleStatus = "draft" | "published";
export type TenantPageStatus = "draft" | "published";
export type TenantLeadType = "contact" | "newsletter";
export type TenantLeadStatus = "new" | "read" | "replied" | "archived";

export interface NavLinkItem {
  label: string;
  href: string;
  isExternal?: boolean;
}

export interface HomepageSectionsConfig {
  showHero: boolean;
  showStats: boolean;
  showCourses: boolean;
  showFeatures: boolean;
  showTestimonials: boolean;
  showBlog: boolean;
  showFaq: boolean;
  showCta: boolean;
}

export interface HomepageHeroConfig {
  badge?: string;
  headline?: string;
  subheadline?: string;
  primaryCtaLabel?: string;
  primaryCtaHref?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  heroImageUrl?: string;
}

export interface ThemeOverridesConfig {
  primaryColor?: string;
  accentColor?: string;
}

export interface BlogSectionBlock {
  id: string;
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  callout?: {
    tone: "tip" | "warning" | "info";
    title: string;
    body: string;
  };
  table?: {
    headers: string[];
    rows: string[][];
  };
  stats?: Array<{
    label: string;
    value: string;
    hint?: string;
  }>;
  checklist?: string[];
}

export interface BlogFaqItem {
  question: string;
  answer: string;
}

export interface BlogFeaturedImage {
  url: string;
  alt: string;
  caption?: string;
}

export interface DocSectionBlock {
  id: string;
  heading: string;
  body: string;
  bullets?: string[];
  tip?: string;
}
