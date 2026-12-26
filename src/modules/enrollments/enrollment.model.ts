import { Schema, model, type Document, type Types } from "mongoose";
import type { EnrollmentStatus } from "../../types/common.types.js";

export interface IEnrollment extends Document {
  studentId: Types.ObjectId;
  courseId: Types.ObjectId;
  instructorId: Types.ObjectId;
  academySlug?: string;
  amount: number;
  currency: "BDT";
  status: EnrollmentStatus;
  paymentTransactionId?: string;
  completedLessonIds?: string[];
  approvedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const enrollmentSchema = new Schema<IEnrollment>(
  {
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    courseId: {
      type: Schema.Types.ObjectId,
      ref: "Course",
      required: true,
      index: true,
    },
    instructorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    academySlug: { type: String, lowercase: true, trim: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ["BDT"], default: "BDT" },
    status: {
      type: String,
      enum: ["Pending", "Paid", "Approved", "Completed", "Cancelled"],
      default: "Pending",
      index: true,
    },
    paymentTransactionId: { type: String, trim: true },
    completedLessonIds: { type: [String], default: [] },
    approvedAt: { type: Date },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

// Compound indexes for double-enrollment checks & tenant student/approval dashboards
enrollmentSchema.index({ studentId: 1, courseId: 1 });
enrollmentSchema.index({ instructorId: 1, status: 1, createdAt: -1 });
enrollmentSchema.index({ courseId: 1, status: 1 });

export const Enrollment = model<IEnrollment>("Enrollment", enrollmentSchema);
