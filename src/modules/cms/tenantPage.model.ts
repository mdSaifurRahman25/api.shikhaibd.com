import mongoose, { Schema, type Document, type Types } from "mongoose";
import type { TenantPageStatus } from "../../types/cms.types.js";

export interface ITenantPage extends Document {
  ownerId: Types.ObjectId;
  slug: string;
  title: string;
  subtitle?: string;
  content: string;
  status: TenantPageStatus;
  isSystemPage: boolean;
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrl?: string;
  noIndex: boolean;
  noFollow: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const tenantPageSchema = new Schema<ITenantPage>(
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
      maxlength: 180,
    },
    subtitle: {
      type: String,
      trim: true,
      default: "",
    },
    content: {
      type: String,
      required: true,
      default: "",
    },
    status: {
      type: String,
      enum: ["draft", "published"],
      default: "published",
      index: true,
    },
    isSystemPage: {
      type: Boolean,
      default: false,
    },
    seoTitle: { type: String, trim: true, default: "" },
    seoDescription: { type: String, trim: true, default: "" },
    canonicalUrl: { type: String, trim: true, default: "" },
    noIndex: { type: Boolean, default: false },
    noFollow: { type: Boolean, default: false },
  },
  {
    collection: "tenant_pages",
    timestamps: true,
  }
);

tenantPageSchema.index({ ownerId: 1, slug: 1 }, { unique: true });

export const TenantPage = mongoose.model<ITenantPage>(
  "TenantPage",
  tenantPageSchema
);
