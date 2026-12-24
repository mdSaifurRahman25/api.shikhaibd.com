import crypto from "node:crypto";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";
import { decryptSecret } from "../../utils/crypto.js";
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
  type SslCommerzCredentials,
} from "./providers/sslcommerz.provider.js";
import {
  initEpsSession,
  verifyEpsTransactionStatus,
  type EpsCredentials,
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

export interface CourseFeeBreakdown {
  baseAmount: number;
  gatewayPercent: number;
  platformPercent: number;
  totalFeePercent: number;
  gatewayFeeBDT: number;
  platformFeeBDT: number;
  totalFeeBDT: number;
  totalPayableBDT: number;
  netPayableBDT: number;
  gatewayOwner: "platform" | "tenant";
}

export const calculateCourseFeeBreakdown = (
  coursePrice: number,
  provider: "sslcommerz" | "eps",
  gatewayOwner: "platform" | "tenant"
): CourseFeeBreakdown => {
  if (coursePrice <= 0) {
    return {
      baseAmount: 0,
      gatewayPercent: 0,
      platformPercent: 0,
      totalFeePercent: 0,
      gatewayFeeBDT: 0,
      platformFeeBDT: 0,
      totalFeeBDT: 0,
      totalPayableBDT: 0,
      netPayableBDT: 0,
      gatewayOwner,
    };
  }

  const gatewayPercent =
    provider === "eps" ? env.EPS_FEE_PERCENT : env.SSLCOMMERZ_FEE_PERCENT;
  const platformPercent =
    gatewayOwner === "platform" ? env.PLATFORM_DISBURSEMENT_FEE_PERCENT : 0;

  const gatewayFeeBDT = Math.ceil((coursePrice * gatewayPercent) / 100);
  const platformFeeBDT = Math.ceil((coursePrice * platformPercent) / 100);
  const totalFeeBDT = gatewayFeeBDT + platformFeeBDT;

  return {
    baseAmount: coursePrice,
    gatewayPercent,
    platformPercent,
    totalFeePercent: Number((gatewayPercent + platformPercent).toFixed(2)),
    gatewayFeeBDT,
    platformFeeBDT,
    totalFeeBDT,
    totalPayableBDT: coursePrice + totalFeeBDT,
    netPayableBDT: coursePrice,
    gatewayOwner,
  };
};

interface ResolvedTenantGateway {
  gatewayOwner: "platform" | "tenant";
  sslCreds?: SslCommerzCredentials;
  epsCreds?: EpsCredentials;
}

const resolveCoursePaymentGateway = async (
  instructorId: string,
  provider: "sslcommerz" | "eps"
): Promise<ResolvedTenantGateway> => {
  const owner = await User.findById(instructorId)
    .select(
      "+paymentConfig.sslcommerz.storePassEncrypted +paymentConfig.eps.passwordEncrypted +paymentConfig.eps.hashKeyEncrypted"
    )
    .lean();

  const cfg = owner?.paymentConfig;
  if (!cfg || cfg.mode !== "custom") {
    return { gatewayOwner: "platform" };
  }

  if (
    provider === "sslcommerz" &&
    cfg.sslcommerz?.storeId &&
    cfg.sslcommerz?.storePassEncrypted
  ) {
    return {
      gatewayOwner: "tenant",
      sslCreds: {
        storeId: cfg.sslcommerz.storeId,
        storePass: decryptSecret(cfg.sslcommerz.storePassEncrypted),
        isLive: Boolean(cfg.sslcommerz.isLive),
      },
    };
  }

  if (
    provider === "eps" &&
    cfg.eps?.username &&
    cfg.eps?.passwordEncrypted &&
    cfg.eps?.hashKeyEncrypted &&
    cfg.eps?.merchantId &&
    cfg.eps?.storeId
  ) {
    return {
      gatewayOwner: "tenant",
      epsCreds: {
        baseUrl: cfg.eps.baseUrl || "https://sandboxpgapi.eps.com.bd",
        username: cfg.eps.username,
        password: decryptSecret(cfg.eps.passwordEncrypted),
        hashKey: decryptSecret(cfg.eps.hashKeyEncrypted),
        merchantId: cfg.eps.merchantId,
        storeId: cfg.eps.storeId,
      },
    };
  }

  // Fallback safely to ShikhaiBD managed gateway if custom creds for this provider are incomplete
  return { gatewayOwner: "platform" };
};

export const getCourseFeeQuote = async (courseId: string) => {
  const course = await Course.findById(courseId)
    .select("price instructorId isPublished")
    .lean();
  if (!course) {
    throw new AppError("Course not found", 404);
  }

  const [sslResolved, epsResolved] = await Promise.all([
    resolveCoursePaymentGateway(course.instructorId.toString(), "sslcommerz"),
    resolveCoursePaymentGateway(course.instructorId.toString(), "eps"),
  ]);

  return {
    courseId: course._id.toString(),
    baseAmount: course.price,
    sslcommerz: calculateCourseFeeBreakdown(
      course.price,
      "sslcommerz",
      sslResolved.gatewayOwner
    ),
    eps: calculateCourseFeeBreakdown(
      course.price,
      "eps",
      epsResolved.gatewayOwner
    ),
  };
};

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

    const resolved = await resolveCoursePaymentGateway(
      course.instructorId.toString(),
      "sslcommerz"
    );
    const fees = calculateCourseFeeBreakdown(
      course.price,
      "sslcommerz",
      resolved.gatewayOwner
    );

    const tranId = generateTransactionId("CRS");
    const payment = await Payment.create({
      userId: actor.id,
      instructorId: course.instructorId,
      enrollmentId: enrollment._id,
      courseId: course._id,
      paymentType: "course_enrollment",
      provider: "sslcommerz",
      gatewayOwner: resolved.gatewayOwner,
      transactionId: tranId,
      baseAmount: fees.baseAmount,
      gatewayFeeBDT: fees.gatewayFeeBDT,
      platformFeeBDT: fees.platformFeeBDT,
      netPayableBDT: fees.netPayableBDT,
      amount: fees.totalPayableBDT,
      currency: "BDT",
      status: "pending",
      verified: false,
    });

    const session = await initSslCommerzSession(
      {
        totalAmount: fees.totalPayableBDT,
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
      },
      resolved.sslCreds
    );

    payment.gatewaySessionId = session.sessionKey;
    await payment.save();

    return {
      freeEnrollment: false,
      transactionId: tranId,
      gatewayPageUrl: session.gatewayPageUrl,
      amount: fees.totalPayableBDT,
      feeBreakdown: fees,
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

  // Server-to-server validation against SSLCommerz Validator API (using tenant creds if custom)
  let sslCreds: SslCommerzCredentials | undefined;
  if (payment.gatewayOwner === "tenant" && payment.instructorId) {
    const resolved = await resolveCoursePaymentGateway(
      payment.instructorId.toString(),
      "sslcommerz"
    );
    sslCreds = resolved.sslCreds;
  }
  const validation = await validateSslCommerzPayment(valId, sslCreds);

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

    const resolved = await resolveCoursePaymentGateway(
      course.instructorId.toString(),
      "eps"
    );
    const fees = calculateCourseFeeBreakdown(
      course.price,
      "eps",
      resolved.gatewayOwner
    );

    const payment = await Payment.create({
      userId: actor.id,
      instructorId: course.instructorId,
      enrollmentId: enrollment._id,
      courseId: course._id,
      paymentType: "course_enrollment",
      provider: "eps",
      gatewayOwner: resolved.gatewayOwner,
      transactionId: merchantTransactionId,
      baseAmount: fees.baseAmount,
      gatewayFeeBDT: fees.gatewayFeeBDT,
      platformFeeBDT: fees.platformFeeBDT,
      netPayableBDT: fees.netPayableBDT,
      amount: fees.totalPayableBDT,
      currency: "BDT",
      status: "pending",
      verified: false,
    });

    const query = `merchantTransactionId=${encodeURIComponent(merchantTransactionId)}`;
    const session = await initEpsSession(
      {
        merchantTransactionId,
        customerOrderId: payment._id.toString(),
        totalAmount: fees.totalPayableBDT,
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
      },
      resolved.epsCreds
    );

    payment.gatewaySessionId = session.epsTransactionId;
    await payment.save();

    return {
      freeEnrollment: false,
      transactionId: merchantTransactionId,
      gatewayPageUrl: session.gatewayPageUrl,
      amount: fees.totalPayableBDT,
      feeBreakdown: fees,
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

  let epsCreds: EpsCredentials | undefined;
  if (payment.gatewayOwner === "tenant" && payment.instructorId) {
    const resolved = await resolveCoursePaymentGateway(
      payment.instructorId.toString(),
      "eps"
    );
    epsCreds = resolved.epsCreds;
  }
  const verification = await verifyEpsTransactionStatus(tranId, epsCreds);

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
