import mongoose, { Schema, type Document, type Types } from "mongoose";
import type {
  DocArticleStatus,
  DocSectionBlock,
} from "../../types/cms.types.js";

export interface ITenantDocArticle extends Document {
  ownerId: Types.ObjectId;
  slug: string;
  category: string;
  order: number;
  title: string;
  summary: string;
  status: DocArticleStatus;
  readingTimeMinutes: number;
  seoTitle?: string;
  seoDescription?: string;
  noIndex: boolean;
  noFollow: boolean;
  sections: DocSectionBlock[];
  createdAt: Date;
  updatedAt: Date;
}

const tenantDocArticleSchema = new Schema<ITenantDocArticle>(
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
    category: {
      type: String,
      required: true,
      trim: true,
      default: "Getting Started",
    },
    order: {
      type: Number,
      default: 1,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    status: {
      type: String,
      enum: ["draft", "published"],
      default: "published",
      index: true,
    },
    readingTimeMinutes: {
      type: Number,
      default: 4,
      min: 1,
    },
    seoTitle: { type: String, trim: true, default: "" },
    seoDescription: { type: String, trim: true, default: "" },
    noIndex: { type: Boolean, default: false },
    noFollow: { type: Boolean, default: false },
    sections: {
      type: Schema.Types.Mixed,
      default: [],
    },
  },
  {
    collection: "tenant_doc_articles",
    timestamps: true,
  }
);

tenantDocArticleSchema.index({ ownerId: 1, slug: 1 }, { unique: true });
tenantDocArticleSchema.index({ ownerId: 1, category: 1, order: 1 });

export const TenantDocArticle = mongoose.model<ITenantDocArticle>(
  "TenantDocArticle",
  tenantDocArticleSchema
);
