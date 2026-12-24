import { Schema, model, type Document, type Types } from "mongoose";

export interface IAiKnowledge extends Document {
  scope: "platform" | "academy";
  instructorId?: Types.ObjectId | null;
  courseId?: Types.ObjectId | null;
  topic: string;
  question: string;
  answer: string;
  tags: string[];
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const aiKnowledgeSchema = new Schema<IAiKnowledge>(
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
      index: true,
    },
    topic: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    question: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    answer: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    tags: {
      type: [String],
      default: [],
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

aiKnowledgeSchema.index({ scope: 1, instructorId: 1, courseId: 1, createdAt: -1 });

export const AiKnowledge = model<IAiKnowledge>(
  "AiKnowledge",
  aiKnowledgeSchema
);
