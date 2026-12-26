import mongoose, { Schema, type Document, type Types } from "mongoose";
import type {
  TenantLeadStatus,
  TenantLeadType,
} from "../../types/cms.types.js";

export interface ITenantLead extends Document {
  ownerId: Types.ObjectId;
  type: TenantLeadType;
  name?: string;
  email: string;
  phone?: string;
  subject?: string;
  message?: string;
  sourcePath?: string;
  status: TenantLeadStatus;
  replyMessage?: string;
  repliedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const tenantLeadSchema = new Schema<ITenantLead>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["contact", "newsletter"],
      required: true,
      index: true,
    },
    name: { type: String, trim: true, default: "" },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    phone: { type: String, trim: true, default: "" },
    subject: { type: String, trim: true, default: "" },
    message: { type: String, trim: true, default: "" },
    sourcePath: { type: String, trim: true, default: "/" },
    status: {
      type: String,
      enum: ["new", "read", "replied", "archived"],
      default: "new",
    },
    replyMessage: { type: String, trim: true, default: "" },
    repliedAt: { type: Date, default: null },
  },
  {
    collection: "tenant_leads",
    timestamps: true,
  }
);

tenantLeadSchema.index({ ownerId: 1, type: 1, createdAt: -1 });

export const TenantLead = mongoose.model<ITenantLead>(
  "TenantLead",
  tenantLeadSchema
);
