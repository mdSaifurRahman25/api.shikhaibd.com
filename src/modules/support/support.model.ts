import { Schema, model, type Document, type Types } from "mongoose";
import type { SupportTicketStatus } from "../../types/common.types.js";

export interface ISupportMessage {
  senderId: Types.ObjectId;
  senderName: string;
  senderRole: string;
  message: string;
  images: string[];
  createdAt: Date;
}

export interface ISupportTicket extends Document {
  userId: Types.ObjectId;
  targetScope: "platform" | "tenant";
  tenantInstructorId?: Types.ObjectId;
  subject: string;
  category: "billing" | "technical" | "custom_domain" | "general";
  message: string;
  images: string[];
  messages: ISupportMessage[];
  status: SupportTicketStatus;
  adminReply?: string;
  repliedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const supportMessageSchema = new Schema<ISupportMessage>(
  {
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    senderName: { type: String, required: true, trim: true },
    senderRole: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    images: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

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
    images: { type: [String], default: [] },
    messages: { type: [supportMessageSchema], default: [] },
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
