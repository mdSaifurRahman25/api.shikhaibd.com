import { Schema, model, type Document, type Types } from "mongoose";
import type {
  PaymentProvider,
  PaymentStatus,
  PaymentType,
  SubscriptionPlan,
} from "../../types/common.types.js";

export interface IPayment extends Document {
  userId: Types.ObjectId;
  instructorId?: Types.ObjectId;
  enrollmentId?: Types.ObjectId;
  courseId?: Types.ObjectId;
  paymentType: PaymentType;
  subscriptionPlan?: SubscriptionPlan;
  provider: PaymentProvider;
  gatewayOwner: "platform" | "tenant";
  transactionId: string;
  gatewaySessionId?: string;
  baseAmount: number;
  gatewayFeeBDT: number;
  platformFeeBDT: number;
  netPayableBDT: number;
  amount: number;
  currency: "BDT";
  status: PaymentStatus;
  verified: boolean;
  gatewayPayload?: Record<string, unknown>;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    instructorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    enrollmentId: {
      type: Schema.Types.ObjectId,
      ref: "Enrollment",
      index: true,
    },
    courseId: {
      type: Schema.Types.ObjectId,
      ref: "Course",
    },
    paymentType: {
      type: String,
      enum: ["course_enrollment", "saas_subscription"],
      required: true,
      index: true,
    },
    subscriptionPlan: {
      type: String,
      enum: ["free", "exam_pro", "starter", "essential", "complete", "growth", "scale"],
    },
    provider: {
      type: String,
      enum: ["sslcommerz", "eps"],
      required: true,
      index: true,
    },
    gatewayOwner: {
      type: String,
      enum: ["platform", "tenant"],
      default: "platform",
      index: true,
    },
    transactionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    gatewaySessionId: { type: String, trim: true },
    baseAmount: { type: Number, default: 0, min: 0 },
    gatewayFeeBDT: { type: Number, default: 0, min: 0 },
    platformFeeBDT: { type: Number, default: 0, min: 0 },
    netPayableBDT: { type: Number, default: 0, min: 0 },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ["BDT"], default: "BDT" },
    status: {
      type: String,
      enum: ["pending", "completed", "failed", "cancelled"],
      default: "pending",
      index: true,
    },
    verified: { type: Boolean, default: false, index: true },
    gatewayPayload: { type: Schema.Types.Mixed },
    paidAt: { type: Date },
  },
  { timestamps: true }
);

// Tenant-first compound indexes for payout ledgers and student payment history
paymentSchema.index({ instructorId: 1, status: 1, createdAt: -1 });
paymentSchema.index({ userId: 1, createdAt: -1 });

export const Payment = model<IPayment>("Payment", paymentSchema);
