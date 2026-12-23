import { Schema, model, type Document, type Types } from "mongoose";
import type {
  PaymentProvider,
  PaymentStatus,
  PaymentType,
  SubscriptionPlan,
} from "../../types/common.types.js";

export interface IPayment extends Document {
  userId: Types.ObjectId;
  enrollmentId?: Types.ObjectId;
  courseId?: Types.ObjectId;
  paymentType: PaymentType;
  subscriptionPlan?: SubscriptionPlan;
  provider: PaymentProvider;
  transactionId: string;
  gatewaySessionId?: string;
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
      enum: ["free", "essential", "complete", "growth", "scale"],
    },
    provider: {
      type: String,
      enum: ["sslcommerz", "eps"],
      required: true,
      index: true,
    },
    transactionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    gatewaySessionId: { type: String, trim: true },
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

export const Payment = model<IPayment>("Payment", paymentSchema);
