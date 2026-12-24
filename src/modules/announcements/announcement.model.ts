import { Schema, model, type Document, type Types } from "mongoose";

export interface IAnnouncement extends Document {
  instructorId: Types.ObjectId;
  authorId: Types.ObjectId;
  authorName: string;
  authorRole: string;
  courseId?: Types.ObjectId | null;
  title: string;
  message: string;
  priority: "normal" | "important";
  createdAt: Date;
  updatedAt: Date;
}

const announcementSchema = new Schema<IAnnouncement>(
  {
    instructorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    authorName: {
      type: String,
      required: true,
      trim: true,
    },
    authorRole: {
      type: String,
      required: true,
      trim: true,
    },
    courseId: {
      type: Schema.Types.ObjectId,
      ref: "Course",
      default: null,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    priority: {
      type: String,
      enum: ["normal", "important"],
      default: "normal",
    },
  },
  { timestamps: true }
);

announcementSchema.index({ instructorId: 1, courseId: 1, createdAt: -1 });

export const Announcement = model<IAnnouncement>(
  "Announcement",
  announcementSchema
);
