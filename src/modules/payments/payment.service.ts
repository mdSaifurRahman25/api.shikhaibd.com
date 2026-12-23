import crypto from "node:crypto";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";
import { Course } from "../courses/course.model.js";
import { Enrollment } from "../enrollments/enrollment.model.js";
import {
  createEnrollment,
  reserveCourseSeatAtomically,
} from "../enrollments/enrollment.service.js";
import { User } from "../users/user.model.js";
import { Payment, type IPayment } from "./payment.model.js";
import {
  initSslCommerzSession,
  validateSslCommerzPayment,
} from "./providers/sslcommerz.provider.js";
import {
  initEpsSession,
  verifyEpsTransactionStatus,
} from "./providers/eps.provider.js";
import {
  SAAS_PLAN_PRICES_BDT,
  type PaidSubscriptionPlan,
} from "../../types/payment.types.js";
import type { AuthenticatedUser } from "../../types/common.types.js";

const generateTransactionId = (prefix: "CRS" | "SUB"): string => {
  const randomPart = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `SHK-${prefix}-${Date.now()}-${randomPart}`;
};

/**
 * EPS requires a numeric merchantTransactionId of at least 10 digits.
 */
const generateEpsMerchantTransactionId = (): string => {
  const suffix = Math.floor(100 + Math.random() * 900);
  return `${Date.now()}${suffix}`;
};

const getApiCallbackBaseUrl = (): string =>
  env.BETTER_AUTH_URL.replace(/\/+$/, "");

/**
 * Unified idempotent fulfillment executed ONLY after server-to-server gateway validation.
 * Works identically for both SSLCommerz and EPS (added in Commit 12).
 */
export const fulfillVerifiedPayment = async (
  payment: IPayment,
  gatewayData: Record<string, unknown>
): Promise<IPayment> => {
  // Idempotency guard: if both success callback and IPN webhook arrive, never fulfill twice
  if (payment.verified && payment.status === "completed") {
    return payment;
  }

  if (payment.paymentType === "course_enrollment" && payment.enrollmentId) {
    const enrollment = await Enrollment.findById(payment.enrollmentId);
    if (!enrollment) {
      throw new AppError("Associated enrollment record not found", 404);
    }

    if (enrollment.status === "Pending") {
      await reserveCourseSeatAtomically(enrollment.courseId.toString());
      enrollment.status = "Paid";
      enrollment.paymentTransactionId = payment.transactionId;
      await enrollment.save();
    }
  } else if (
    payment.paymentType === "saas_subscription" &&
    payment.subscriptionPlan &&
    payment.subscriptionPlan !== "free"
  ) {
    const user = await User.findById(payment.userId);
    if (user) {
      user.subscriptionPlan = payment.subscriptionPlan;
      user.subscriptionStatus = "active";
      user.subscriptionExpiresAt = new Date(
        Date.now() + 30 * 24 * 60 * 60 * 1000
      );
      if (user.role === "student") {
        user.role = "instructor";
      }
      await user.save();
    }
  }

  payment.status = "completed";
  payment.verified = true;
  payment.paidAt = new Date();
  payment.gatewayPayload = gatewayData;
  await payment.save();

  return payment;
};

export interface InitSslCommerzInput {
  paymentType: "course_enrollment" | "saas_subscription";
  courseId?: string;
  subscriptionPlan?: PaidSubscriptionPlan;
  customerPhone?: string;
  customerAddress?: string;
}

export const initSslCommerzPayment = async (
  actor: AuthenticatedUser,
  input: InitSslCommerzInput
) => {
  const userDoc = await User.findById(actor.id).select("name email phone").lean();
  const customerName = userDoc?.name || "ShikhaiBD Learner";
  const customerEmail = userDoc?.email || actor.email;
  const customerPhone = input.customerPhone || userDoc?.phone || "01700000000";
  const customerAddress = input.customerAddress || "Dhaka, Bangladesh";

  const callbackBase = `${getApiCallbackBaseUrl()}/api/v1/payments/sslcommerz`;

  if (input.paymentType === "course_enrollment") {
    if (!input.courseId) {
      throw new AppError("courseId is required", 400);
    }

    const course = await Course.findById(input.courseId);
    if (!course || !course.isPublished) {
      throw new AppError("Course not found or not available", 404);
    }

    // Reuses double-enrollment & seat capacity checks from Enrollment Engine
    const enrollment = await createEnrollment(actor, course._id.toString());

    // Free course: already approved immediately without payment gateway
    if (course.price === 0) {
      return {
        freeEnrollment: true,
        enrollment,
        gatewayPageUrl: null,
        transactionId: null,
      };
    }

    const tranId = generateTransactionId("CRS");
    const payment = await Payment.create({
      userId: actor.id,
      enrollmentId: enrollment._id,
      courseId: course._id,
      paymentType: "course_enrollment",
      provider: "sslcommerz",
      transactionId: tranId,
      amount: course.price,
      currency: "BDT",
      status: "pending",
      verified: false,
    });

    const session = await initSslCommerzSession({
      totalAmount: course.price,
      currency: "BDT",
      tranId,
      successUrl: `${callbackBase}/success`,
      failUrl: `${callbackBase}/fail`,
      cancelUrl: `${callbackBase}/cancel`,
      ipnUrl: `${callbackBase}/ipn`,
      productName: course.title,
      productCategory: course.category,
      customerName,
      customerEmail,
      customerPhone,
      customerAddress,
    });

    payment.gatewaySessionId = session.sessionKey;
    await payment.save();

    return {
      freeEnrollment: false,
      transactionId: tranId,
      gatewayPageUrl: session.gatewayPageUrl,
      amount: course.price,
      currency: "BDT",
      provider: "sslcommerz",
    };
  }

  // SaaS Subscription Checkout (Instructor Academy Plan)
  const plan = input.subscriptionPlan;
  if (!plan || !(plan in SAAS_PLAN_PRICES_BDT)) {
    throw new AppError("Invalid SaaS subscription plan", 400);
  }

  const amount = SAAS_PLAN_PRICES_BDT[plan];
  const tranId = generateTransactionId("SUB");

  const payment = await Payment.create({
    userId: actor.id,
    paymentType: "saas_subscription",
    subscriptionPlan: plan,
    provider: "sslcommerz",
    transactionId: tranId,
    amount,
    currency: "BDT",
    status: "pending",
    verified: false,
  });

  const session = await initSslCommerzSession({
    totalAmount: amount,
    currency: "BDT",
    tranId,
    successUrl: `${callbackBase}/success`,
    failUrl: `${callbackBase}/fail`,
    cancelUrl: `${callbackBase}/cancel`,
    ipnUrl: `${callbackBase}/ipn`,
    productName: `ShikhaiBD SaaS ${plan.toUpperCase()} Plan (Monthly)`,
    productCategory: "SaaS Subscription",
    customerName,
    customerEmail,
    customerPhone,
    customerAddress,
  });

  payment.gatewaySessionId = session.sessionKey;
  await payment.save();

  return {
    freeEnrollment: false,
    transactionId: tranId,
    gatewayPageUrl: session.gatewayPageUrl,
    amount,
    currency: "BDT",
    provider: "sslcommerz",
  };
};

/**
 * Verifies an SSLCommerz callback (Success or IPN) directly with SSLCommerz Validation API.
 */
export const verifyAndCompleteSslCommerzCallback = async (
  body: Record<string, unknown>
): Promise<{ tranId: string; verified: boolean }> => {
  const tranId = String(body.tran_id || "").trim();
  const valId = String(body.val_id || "").trim();

  if (!tranId || !valId) {
    throw new AppError("Missing tran_id or val_id in SSLCommerz callback", 400);
  }

  const payment = await Payment.findOne({ transactionId: tranId });
  if (!payment) {
    throw new AppError("Payment transaction not found", 404);
  }

  // Already verified (e.g., IPN arrived before browser redirect or vice versa)
  if (payment.verified && payment.status === "completed") {
    return { tranId, verified: true };
  }

  // Server-to-server validation against SSLCommerz Validator API
  const validation = await validateSslCommerzPayment(valId);

  const validStatus =
    validation.status === "VALID" || validation.status === "VALIDATED";
  const validatedTranId = String(validation.tran_id || "").trim();
  const validatedAmount = Number(validation.amount || 0);

  if (!validStatus || validatedTranId !== payment.transactionId) {
    payment.status = "failed";
    payment.gatewayPayload = { callback: body, validation };
    await payment.save();
    throw new AppError("SSLCommerz server-to-server validation failed", 400);
  }

  if (Math.abs(validatedAmount - payment.amount) > 0.01) {
    payment.status = "failed";
    payment.gatewayPayload = { callback: body, validation, reason: "amount_mismatch" };
    await payment.save();
    throw new AppError("Payment amount mismatch detected", 400);
  }

  await fulfillVerifiedPayment(payment, { callback: body, validation });
  return { tranId, verified: true };
};

export const markSslCommerzPaymentFailedOrCancelled = async (
  tranId: string,
  status: "failed" | "cancelled",
  payload: Record<string, unknown>
) => {
  if (!tranId) return;
  const payment = await Payment.findOne({ transactionId: tranId });
  if (!payment || payment.verified) return;

  payment.status = status;
  payment.gatewayPayload = payload;
  await payment.save();
};

export const getMyPayments = async (userId: string) => {
  return Payment.find({ userId })
    .populate("courseId", "title slug thumbnail")
    .sort({ createdAt: -1 })
    .lean();
};

export const getPaymentByTranId = async (
  tranId: string,
  actor: AuthenticatedUser
) => {
  const payment = await Payment.findOne({ transactionId: tranId })
    .populate("courseId", "title slug thumbnail price")
    .populate("enrollmentId", "status approvedAt paidAt")
    .lean();

  if (!payment) {
    throw new AppError("Payment record not found", 404);
  }

  if (
    actor.role !== "admin" &&
    payment.userId.toString() !== actor.id
  ) {
    throw new AppError("You do not have permission to view this payment", 403);
  }

  return payment;
};

export const getAllPayments = async () => {
  return Payment.find()
    .populate("userId", "name email role")
    .populate("courseId", "title slug")
    .sort({ createdAt: -1 })
    .lean();
};

export const initEpsPayment = async (
  actor: AuthenticatedUser,
  input: InitSslCommerzInput,
  ipAddress?: string
) => {
  const userDoc = await User.findById(actor.id).select("name email phone").lean();
  const customerName = userDoc?.name || "ShikhaiBD Learner";
  const customerEmail = userDoc?.email || actor.email;
  const customerPhone = input.customerPhone || userDoc?.phone || "01700000000";
  const customerAddress = input.customerAddress || "Dhaka, Bangladesh";

  const callbackBase = `${getApiCallbackBaseUrl()}/api/v1/payments/eps`;
  const merchantTransactionId = generateEpsMerchantTransactionId();

  if (input.paymentType === "course_enrollment") {
    if (!input.courseId) {
      throw new AppError("courseId is required", 400);
    }

    const course = await Course.findById(input.courseId);
    if (!course || !course.isPublished) {
      throw new AppError("Course not found or not available", 404);
    }

    const enrollment = await createEnrollment(actor, course._id.toString());
    if (course.price === 0) {
      return {
        freeEnrollment: true,
        enrollment,
        gatewayPageUrl: null,
        transactionId: null,
      };
    }

    const payment = await Payment.create({
      userId: actor.id,
      enrollmentId: enrollment._id,
      courseId: course._id,
      paymentType: "course_enrollment",
      provider: "eps",
      transactionId: merchantTransactionId,
      amount: course.price,
      currency: "BDT",
      status: "pending",
      verified: false,
    });

    const query = `merchantTransactionId=${encodeURIComponent(merchantTransactionId)}`;
    const session = await initEpsSession({
      merchantTransactionId,
      customerOrderId: payment._id.toString(),
      totalAmount: course.price,
      productName: course.title,
      productCategory: course.category,
      customerName,
      customerEmail,
      customerPhone,
      customerAddress,
      successUrl: `${callbackBase}/success?${query}`,
      failUrl: `${callbackBase}/fail?${query}`,
      cancelUrl: `${callbackBase}/cancel?${query}`,
      ipAddress,
    });

    payment.gatewaySessionId = session.epsTransactionId;
    await payment.save();

    return {
      freeEnrollment: false,
      transactionId: merchantTransactionId,
      gatewayPageUrl: session.gatewayPageUrl,
      amount: course.price,
      currency: "BDT",
      provider: "eps" as const,
    };
  }

  // SaaS Subscription Checkout via EPS
  const plan = input.subscriptionPlan;
  if (!plan || !(plan in SAAS_PLAN_PRICES_BDT)) {
    throw new AppError("Invalid SaaS subscription plan", 400);
  }

  const amount = SAAS_PLAN_PRICES_BDT[plan];
  const payment = await Payment.create({
    userId: actor.id,
    paymentType: "saas_subscription",
    subscriptionPlan: plan,
    provider: "eps",
    transactionId: merchantTransactionId,
    amount,
    currency: "BDT",
    status: "pending",
    verified: false,
  });

  const query = `merchantTransactionId=${encodeURIComponent(merchantTransactionId)}`;
  const session = await initEpsSession({
    merchantTransactionId,
    customerOrderId: payment._id.toString(),
    totalAmount: amount,
    productName: `ShikhaiBD SaaS ${plan.toUpperCase()} Plan (Monthly)`,
    productCategory: "SaaS Subscription",
    customerName,
    customerEmail,
    customerPhone,
    customerAddress,
    successUrl: `${callbackBase}/success?${query}`,
    failUrl: `${callbackBase}/fail?${query}`,
    cancelUrl: `${callbackBase}/cancel?${query}`,
    ipAddress,
  });

  payment.gatewaySessionId = session.epsTransactionId;
  await payment.save();

  return {
    freeEnrollment: false,
    transactionId: merchantTransactionId,
    gatewayPageUrl: session.gatewayPageUrl,
    amount,
    currency: "BDT",
    provider: "eps" as const,
  };
};

export const verifyAndCompleteEpsTransaction = async (
  merchantTransactionId: string
): Promise<{
  tranId: string;
  state: "completed" | "failed" | "cancelled" | "pending";
  verified: boolean;
}> => {
  const tranId = merchantTransactionId.trim();
  if (!tranId) {
    throw new AppError("Missing merchantTransactionId", 400);
  }

  const payment = await Payment.findOne({ transactionId: tranId, provider: "eps" });
  if (!payment) {
    throw new AppError("EPS payment transaction not found", 404);
  }

  if (payment.verified && payment.status === "completed") {
    return { tranId, state: "completed", verified: true };
  }

  const verification = await verifyEpsTransactionStatus(tranId);

  if (verification.state === "completed") {
    if (
      verification.totalAmount > 0 &&
      Math.abs(verification.totalAmount - payment.amount) > 0.01
    ) {
      payment.status = "failed";
      payment.gatewayPayload = {
        verification: verification.raw,
        reason: "amount_mismatch",
      };
      await payment.save();
      return { tranId, state: "failed", verified: false };
    }

    await fulfillVerifiedPayment(payment, { verification: verification.raw });
    return { tranId, state: "completed", verified: true };
  }

  if (verification.state === "failed" || verification.state === "cancelled") {
    payment.status = verification.state;
    payment.gatewayPayload = { verification: verification.raw };
    await payment.save();
    return { tranId, state: verification.state, verified: false };
  }

  return { tranId, state: "pending", verified: false };
};
