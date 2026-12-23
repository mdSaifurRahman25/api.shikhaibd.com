import { Schema, model, Document } from "mongoose";

export interface ICourse extends Document {
  title: string;
  slug: string;
  isPublished: boolean;
}

const courseSchema = new Schema<ICourse>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    isPublished: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Course = model<ICourse>("Course", courseSchema);