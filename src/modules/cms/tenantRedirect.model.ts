import mongoose, { Schema, type Document, type Types } from "mongoose";

export interface ITenantRedirect extends Document {
  ownerId: Types.ObjectId;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const tenantRedirectSchema = new Schema<ITenantRedirect>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    fromPath: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    toPath: {
      type: String,
      required: true,
      trim: true,
    },
    statusCode: {
      type: Number,
      enum: [301, 302],
      default: 301,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: "tenant_redirects",
    timestamps: true,
  }
);

tenantRedirectSchema.index({ ownerId: 1, fromPath: 1 }, { unique: true });

export const TenantRedirect = mongoose.model<ITenantRedirect>(
  "TenantRedirect",
  tenantRedirectSchema
);
