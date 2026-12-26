import { Schema, model, type Document, type Types } from "mongoose";
import type { CourseLevel } from "../../types/common.types.js";

export interface ILessonAttachment {
  title: string;
  fileUrl: string;
  fileType?: string;
}

export interface ICourseLesson {
  title: string;
  videoUrl?: string;
  textContent?: string;
  attachments: ILessonAttachment[];
  durationMinutes: number;
  isFreePreview: boolean;
}

export interface ICourseModule {
  title: string;
  order: number;
  lessons: ICourseLesson[];
}

export interface ICourse extends Document {
  title: string;
  slug: string;
  description: string;
  category: string;
  level: CourseLevel;
  price: number;
  currency: "BDT";
  seatLimit: number;
  isUnlimitedSeats: boolean;
  enrolledCount: number;
  instructorId: Types.ObjectId;
  academySlug?: string;
  thumbnail: string;
  modules: ICourseModule[];
  isPublished: boolean;
  targetAudience?: string[];
  createdAt: Date;
  updatedAt: Date;
}

const lessonAttachmentSchema = new Schema<ILessonAttachment>(
  {
    title: { type: String, required: true, trim: true },
    fileUrl: { type: String, required: true, trim: true },
    fileType: { type: String, trim: true },
  },
  { _id: false }
);

const courseLessonSchema = new Schema<ICourseLesson>(
  {
    title: { type: String, required: true, trim: true },
    videoUrl: { type: String, trim: true },
    textContent: { type: String, default: "" },
    attachments: { type: [lessonAttachmentSchema], default: [] },
    durationMinutes: { type: Number, default: 10, min: 1 },
    isFreePreview: { type: Boolean, default: false },
  },
  { _id: true }
);

const courseModuleSchema = new Schema<ICourseModule>(
  {
    title: { type: String, required: true, trim: true },
    order: { type: Number, default: 1, min: 1 },
    lessons: { type: [courseLessonSchema], default: [] },
  },
  { _id: true }
);

const courseSchema = new Schema<ICourse>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, required: true, trim: true },
    targetAudience: { type: [String], default: [] },
    category: { type: String, required: true, trim: true, index: true },
    level: {
      type: String,
      enum: ["beginner", "intermediate", "advanced"],
      default: "beginner",
      index: true,
    },
    price: { type: Number, required: true, min: 0, index: true },
    currency: { type: String, enum: ["BDT"], default: "BDT" },
    seatLimit: { type: Number, required: true, min: 0, default: 50 },
    isUnlimitedSeats: { type: Boolean, default: false },
    enrolledCount: { type: Number, default: 0, min: 0 },
    instructorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    academySlug: { type: String, lowercase: true, trim: true, index: true },
    thumbnail: {
      type: String,
      default: "https://placehold.co/800x450/0f172a/6366f1?text=ShikhaiBD+Course",
    },
    modules: { type: [courseModuleSchema], default: [] },
    isPublished: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

// Tenant-first compound indexes for multi-tenant catalog & dashboard queries
courseSchema.index({ instructorId: 1, isPublished: 1, createdAt: -1 });
courseSchema.index({ academySlug: 1, isPublished: 1, createdAt: -1 });

// Text index for fast server-side search on title & description
courseSchema.index({ title: "text", description: "text", category: "text" });

export const Course = model<ICourse>("Course", courseSchema);
