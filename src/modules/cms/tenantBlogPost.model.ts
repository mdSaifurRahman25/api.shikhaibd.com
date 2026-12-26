import mongoose, { Schema, type Document, type Types } from "mongoose";
import type {
  BlogFaqItem,
  BlogFeaturedImage,
  BlogPostStatus,
  BlogSectionBlock,
} from "../../types/cms.types.js";

export interface ITenantBlogPost extends Document {
  ownerId: Types.ObjectId;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  authorName: string;
  authorRole: string;
  authorAvatar?: string;
  status: BlogPostStatus;
  publishedAt: Date;
  scheduledAt?: Date | null;
  readingTimeMinutes: number;
  targetKeyword: string;
  keywords: string[];
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrl?: string;
  noIndex: boolean;
  noFollow: boolean;
  featuredImage: BlogFeaturedImage;
  keyTakeaways: string[];
  sections: BlogSectionBlock[];
  faqs: BlogFaqItem[];
  createdAt: Date;
  updatedAt: Date;
}

const tenantBlogPostSchema = new Schema<ITenantBlogPost>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    excerpt: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      default: "Guides & Tutorials",
    },
    authorName: {
      type: String,
      required: true,
      trim: true,
      default: "Academy Instructor",
    },
    authorRole: {
      type: String,
      trim: true,
      default: "Lead Instructor",
    },
    authorAvatar: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: ["draft", "scheduled", "published"],
      default: "draft",
      index: true,
    },
    publishedAt: {
      type: Date,
      default: () => new Date(),
    },
    scheduledAt: {
      type: Date,
      default: null,
    },
    readingTimeMinutes: {
      type: Number,
      default: 5,
      min: 1,
    },
    targetKeyword: {
      type: String,
      trim: true,
      default: "",
    },
    keywords: {
      type: [String],
      default: [],
    },
    seoTitle: {
      type: String,
      trim: true,
      default: "",
    },
    seoDescription: {
      type: String,
      trim: true,
      default: "",
    },
    canonicalUrl: {
      type: String,
      trim: true,
      default: "",
    },
    noIndex: {
      type: Boolean,
      default: false,
    },
    noFollow: {
      type: Boolean,
      default: false,
    },
    featuredImage: {
      url: { type: String, trim: true, default: "" },
      alt: { type: String, trim: true, default: "" },
      caption: { type: String, trim: true, default: "" },
    },
    keyTakeaways: {
      type: [String],
      default: [],
    },
    sections: {
      type: Schema.Types.Mixed,
      default: [],
    },
    faqs: {
      type: Schema.Types.Mixed,
      default: [],
    },
  },
  {
    collection: "tenant_blog_posts",
    timestamps: true,
  }
);

tenantBlogPostSchema.index({ ownerId: 1, slug: 1 }, { unique: true });
tenantBlogPostSchema.index({ ownerId: 1, status: 1, scheduledAt: 1 });

export const TenantBlogPost = mongoose.model<ITenantBlogPost>(
  "TenantBlogPost",
  tenantBlogPostSchema
);
