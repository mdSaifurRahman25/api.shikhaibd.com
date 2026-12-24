import { Schema, model, type Document, type Types } from "mongoose";
import type { SupportTicketStatus } from "../../types/common.types.js";

export interface ISupportTicket extends Document {
  userId: Types.ObjectId;
  targetScope: "platform" | "tenant";
  tenantInstructorId?: Types.ObjectId;
  subject: string;
  category: "billing" | "technical" | "custom_domain" | "general";
  message: string;
  status: SupportTicketStatus;
  adminReply?: string;
  repliedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const supportTicketSchema = new Schema<ISupportTicket>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    targetScope: {
      type: String,
      enum: ["platform", "tenant"],
      default: "platform",
      index: true,
    },
    tenantInstructorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    subject: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ["billing", "technical", "custom_domain", "general"],
      default: "general",
    },
    message: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["Open", "In Progress", "Resolved"],
      default: "Open",
      index: true,
    },
    adminReply: { type: String, trim: true },
    repliedAt: { type: Date },
  },
  { timestamps: true }
);

export const SupportTicket = model<ISupportTicket>(
  "SupportTicket",
  supportTicketSchema
);
