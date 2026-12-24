import { Schema, model, type Document, type Types } from "mongoose";

export interface IAiQueryLog extends Document {
  scope: "platform" | "academy";
  instructorId?: Types.ObjectId | null;
  courseId?: Types.ObjectId | null;
  userId?: Types.ObjectId | null;
  visitorName?: string;
  visitorEmail?: string;
  visitorPhone?: string;
  question: string;
  imageUrl?: string;
  aiAnswer: string;
  answeredFromBrain: boolean;
  needsHumanFollowUp: boolean;
  status: "answered" | "unanswered" | "resolved";
  createdAt: Date;
  updatedAt: Date;
}

const aiQueryLogSchema = new Schema<IAiQueryLog>(
  {
    scope: {
      type: String,
      enum: ["platform", "academy"],
      required: true,
      index: true,
    },
    instructorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    courseId: {
      type: Schema.Types.ObjectId,
      ref: "Course",
      default: null,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    visitorName: { type: String, trim: true },
    visitorEmail: { type: String, trim: true, lowercase: true },
    visitorPhone: { type: String, trim: true },
    question: { type: String, required: true, trim: true, maxlength: 2000 },
    imageUrl: { type: String, trim: true },
    aiAnswer: { type: String, required: true },
    answeredFromBrain: { type: Boolean, default: false },
    needsHumanFollowUp: { type: Boolean, default: false, index: true },
    status: {
      type: String,
      enum: ["answered", "unanswered", "resolved"],
      default: "answered",
      index: true,
    },
  },
  { timestamps: true }
);

aiQueryLogSchema.index({ scope: 1, instructorId: 1, createdAt: -1 });
aiQueryLogSchema.index({ userId: 1, createdAt: -1 });

export const AiQueryLog = model<IAiQueryLog>("AiQueryLog", aiQueryLogSchema);
