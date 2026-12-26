import { Schema, model, type Document, type Types } from "mongoose";
import type {
  SubscriptionPlan,
  SubscriptionStatus,
  UserRole,
} from "../../types/common.types.js";

export interface IAcademyBrand {
  logoUrl?: string;
  bannerUrl?: string;
  tagline?: string;
  bio?: string;
  address?: string;
  whatsapp?: string;
  facebookUrl?: string;
  youtubeUrl?: string;
}

export interface ICustomSmtpConfig {
  enabled: boolean;
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  passEncrypted?: string;
  fromEmail?: string;
  fromName?: string;
}

export interface IPaymentGatewayConfig {
  mode: "platform" | "custom";
  payoutMethod?: "bkash" | "nagad" | "bank";
  payoutAccountNumber?: string;
  payoutAccountName?: string;
  sslcommerz?: {
    storeId?: string;
    storePassEncrypted?: string;
    isLive?: boolean;
  };
  eps?: {
    baseUrl?: string;
    username?: string;
    passwordEncrypted?: string;
    hashKeyEncrypted?: string;
    merchantId?: string;
    storeId?: string;
  };
}

export interface IEducationHistoryItem {
  level: "SSC" | "HSC" | "Graduation" | "Post-Graduation";
  institution?: string;
  groupOrSubject?: string;
  passingYear?: string;
}

export interface IAcademicProfile {
  institutionName?: string;
  educationLevel?:
    | "school"
    | "ssc"
    | "hsc"
    | "undergraduate"
    | "postgraduate"
    | "professional"
    | "";
  guardianPhone?: string;
  educationHistory?: IEducationHistoryItem[];
}

export interface IUser extends Document {
  name: string;
  email: string;
  isEmailVerified: boolean;
  emailVerifyOtpHash?: string;
  emailVerifyOtpExpiresAt?: Date;
  phone?: string;
  isPhoneVerified: boolean;
  passwordHash?: string;
  googleId?: string;
  authProvider: "email" | "google";
  resetPasswordOtpHash?: string;
  resetPasswordOtpExpiresAt?: Date;
  role: UserRole;
  tenantScope: string;
  tenantInstructorId?: Types.ObjectId;
  isBlocked: boolean;
  avatar?: string;
  academicProfile?: IAcademicProfile;
  academyName?: string;
  academySlug?: string;
  customDomain?: string;
  isCustomDomainVerified: boolean;
  academyBrand?: IAcademyBrand;
  customSmtp?: ICustomSmtpConfig;
  paymentConfig?: IPaymentGatewayConfig;
  subscriptionPlan: SubscriptionPlan;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const educationHistoryItemSchema = new Schema<IEducationHistoryItem>(
  {
    level: {
      type: String,
      enum: ["SSC", "HSC", "Graduation", "Post-Graduation"],
      required: true,
    },
    institution: { type: String, trim: true },
    groupOrSubject: { type: String, trim: true },
    passingYear: { type: String, trim: true },
  },
  { _id: false }
);

const academicProfileSchema = new Schema<IAcademicProfile>(
  {
    institutionName: { type: String, trim: true },
    educationLevel: {
      type: String,
      enum: [
        "",
        "school",
        "ssc",
        "hsc",
        "undergraduate",
        "postgraduate",
        "professional",
      ],
      default: "",
    },
    guardianPhone: { type: String, trim: true },
    educationHistory: {
      type: [educationHistoryItemSchema],
      default: [],
    },
  },
  { _id: false }
);

const academyBrandSchema = new Schema<IAcademyBrand>(
  {
    logoUrl: { type: String, trim: true },
    bannerUrl: { type: String, trim: true },
    tagline: { type: String, trim: true },
    bio: { type: String, trim: true },
    address: { type: String, trim: true },
    whatsapp: { type: String, trim: true },
    facebookUrl: { type: String, trim: true },
    youtubeUrl: { type: String, trim: true },
  },
  { _id: false }
);

const customSmtpSchema = new Schema<ICustomSmtpConfig>(
  {
    enabled: { type: Boolean, default: false },
    host: { type: String, trim: true },
    port: { type: Number, default: 587 },
    secure: { type: Boolean, default: false },
    user: { type: String, trim: true },
    passEncrypted: { type: String, select: false },
    fromEmail: { type: String, trim: true },
    fromName: { type: String, trim: true },
  },
  { _id: false }
);

const paymentGatewayConfigSchema = new Schema<IPaymentGatewayConfig>(
  {
    mode: {
      type: String,
      enum: ["platform", "custom"],
      default: "platform",
    },
    payoutMethod: {
      type: String,
      enum: ["bkash", "nagad", "bank"],
    },
    payoutAccountNumber: { type: String, trim: true },
    payoutAccountName: { type: String, trim: true },
    sslcommerz: {
      storeId: { type: String, trim: true },
      storePassEncrypted: { type: String, select: false },
      isLive: { type: Boolean, default: false },
    },
    eps: {
      baseUrl: { type: String, trim: true },
      username: { type: String, trim: true },
      passwordEncrypted: { type: String, select: false },
      hashKeyEncrypted: { type: String, select: false },
      merchantId: { type: String, trim: true },
      storeId: { type: String, trim: true },
    },
  },
  { _id: false }
);

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    // Multi-tenant namespace: "platform" for app.shikhaibd.com owners/admins,
    // or tenantInstructorId string for academy students/teachers/staff.
    tenantScope: {
      type: String,
      required: true,
      default: "platform",
      trim: true,
      index: true,
    },
    isEmailVerified: { type: Boolean, default: true },
    emailVerifyOtpHash: { type: String, select: false },
    emailVerifyOtpExpiresAt: { type: Date, select: false },
    phone: { type: String, trim: true },
    isPhoneVerified: { type: Boolean, default: false },
    passwordHash: { type: String, select: false },
    googleId: { type: String, sparse: true, index: true },
    authProvider: {
      type: String,
      enum: ["email", "google"],
      default: "email",
    },
    resetPasswordOtpHash: { type: String, select: false },
    resetPasswordOtpExpiresAt: { type: Date, select: false },
    role: {
      type: String,
      enum: ["student", "instructor", "moderator", "support", "admin"],
      default: "student",
      index: true,
    },
    // Optional: scopes moderator/support staff to a specific instructor's multi-tenant academy
    tenantInstructorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    isBlocked: { type: Boolean, default: false },
    avatar: { type: String, trim: true },
    academicProfile: { type: academicProfileSchema, default: () => ({}) },

    // Multi-tenant Instructor Academy fields
    academyName: { type: String, trim: true },
    academySlug: {
      type: String,
      lowercase: true,
      trim: true,
      unique: true,
      sparse: true,
    },
    customDomain: {
      type: String,
      lowercase: true,
      trim: true,
      unique: true,
      sparse: true,
    },
    isCustomDomainVerified: { type: Boolean, default: false },
    academyBrand: { type: academyBrandSchema, default: () => ({}) },
    customSmtp: { type: customSmtpSchema, default: () => ({ enabled: false }) },
    paymentConfig: {
      type: paymentGatewayConfigSchema,
      default: () => ({ mode: "platform" }),
    },

    // SaaS Subscription fields
    subscriptionPlan: {
      type: String,
      enum: ["free", "exam_pro", "starter", "essential", "complete", "growth", "scale"],
      default: "free",
    },
    subscriptionStatus: {
      type: String,
      enum: ["active", "trial", "expired"],
      default: "trial",
    },
    subscriptionExpiresAt: { type: Date },
  },
  { timestamps: true }
);

// Compound unique index: allows the same email to exist independently across
// app.shikhaibd.com ("platform") and multiple white-label tenant academies!
userSchema.index({ email: 1, tenantScope: 1 }, { unique: true });

export const User = model<IUser>("User", userSchema);
