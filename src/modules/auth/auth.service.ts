import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { User, type IUser } from "../users/user.model.js";
import { AppError } from "../../utils/AppError.js";
import { signAuthToken } from "../../utils/jwt.js";
import { env } from "../../config/env.js";
import type { AuthenticatedUser } from "../../types/common.types.js";

const SALT_ROUNDS = 10;
const OTP_EXPIRY_MS = 15 * 60 * 1000;

const slugify = (input: string): string =>
  input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);

const hashOtp = (otp: string): string =>
  crypto.createHash("sha256").update(otp).digest("hex");

export const serializeUser = (user: IUser) => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  isEmailVerified: user.isEmailVerified ?? true,
  phone: user.phone,
  isPhoneVerified: user.isPhoneVerified,
  role: user.role,
  isBlocked: user.isBlocked,
  avatar: user.avatar,
  academyName: user.academyName,
  academySlug: user.academySlug,
  customDomain: user.customDomain,
  isCustomDomainVerified: user.isCustomDomainVerified,
  subscriptionPlan: user.subscriptionPlan,
  subscriptionStatus: user.subscriptionStatus,
  tenantInstructorId: user.tenantInstructorId?.toString(),
  createdAt: user.createdAt,
});

const buildJwtPayload = (user: IUser): AuthenticatedUser => ({
  id: user._id.toString(),
  email: user.email,
  role: user.role,
  academySlug: user.academySlug,
  tenantInstructorId: user.tenantInstructorId?.toString(),
});

interface RegisterInput {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role?: "student" | "instructor";
  academyName?: string;
  academySlug?: string;
}

export const registerUser = async (input: RegisterInput) => {
  const normalizedEmail = input.email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError("An account with this email already exists", 409);
  }

  const role = input.role === "student" ? "student" : "instructor";
  let academySlug: string | undefined;
  let academyName: string | undefined;

  if (role === "instructor") {
    academyName = input.academyName?.trim() || `${input.name.trim()} Academy`;
    const baseSlug = input.academySlug || slugify(academyName) || "academy";
    const slugTaken = await User.findOne({ academySlug: baseSlug });
    academySlug = slugTaken
      ? `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`
      : baseSlug;
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
  const verificationOtp = String(Math.floor(100000 + Math.random() * 900000));

  const user = await User.create({
    name: input.name.trim(),
    email: normalizedEmail,
    isEmailVerified: false,
    emailVerifyOtpHash: hashOtp(verificationOtp),
    emailVerifyOtpExpiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
    phone: input.phone?.trim(),
    passwordHash,
    role,
    academyName,
    academySlug,
  });

  console.log(
    `[ShikhaiBD Email Verification] Code for ${normalizedEmail}: ${verificationOtp}`
  );

  return {
    user: serializeUser(user),
    requiresEmailVerification: true,
    // Temporary preview code until production SMTP provider is connected
    ...(process.env.SMTP_HOST ? {} : { devOtp: verificationOtp }),
  };
};

export const verifyEmailWithOtp = async (email: string, otp: string) => {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select(
    "+emailVerifyOtpHash +emailVerifyOtpExpiresAt"
  );

  if (!user) {
    throw new AppError("Account not found", 404);
  }

  if (user.isEmailVerified) {
    const token = signAuthToken(buildJwtPayload(user));
    return { user: serializeUser(user), token };
  }

  if (
    !user.emailVerifyOtpHash ||
    !user.emailVerifyOtpExpiresAt ||
    user.emailVerifyOtpExpiresAt.getTime() < Date.now()
  ) {
    throw new AppError(
      "Verification code has expired. Please request a new code.",
      400
    );
  }

  if (hashOtp(otp.trim()) !== user.emailVerifyOtpHash) {
    throw new AppError("Invalid verification code", 400);
  }

  user.isEmailVerified = true;
  user.emailVerifyOtpHash = undefined;
  user.emailVerifyOtpExpiresAt = undefined;
  await user.save();

  const token = signAuthToken(buildJwtPayload(user));
  return { user: serializeUser(user), token };
};

export const resendEmailVerificationOtp = async (email: string) => {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    throw new AppError("No account found with this email", 404);
  }
  if (user.isEmailVerified) {
    throw new AppError("This email is already verified. Please sign in.", 400);
  }

  const verificationOtp = String(Math.floor(100000 + Math.random() * 900000));
  user.emailVerifyOtpHash = hashOtp(verificationOtp);
  user.emailVerifyOtpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  await user.save();

  console.log(
    `[ShikhaiBD Email Verification Resend] Code for ${normalizedEmail}: ${verificationOtp}`
  );

  return {
    message: "A new 6-digit verification code has been sent to your email.",
    ...(process.env.SMTP_HOST ? {} : { devOtp: verificationOtp }),
  };
};

export const loginUser = async (email: string, password: string) => {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select(
    "+passwordHash"
  );

  if (!user || !user.passwordHash) {
    throw new AppError("Invalid email or password", 401);
  }

  if (user.isBlocked) {
    throw new AppError(
      "Your account has been blocked. Please contact support.",
      403
    );
  }

  if (user.isEmailVerified === false) {
    throw new AppError(
      "Please verify your email address before signing in.",
      403
    );
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError("Invalid email or password", 401);
  }

  const token = signAuthToken(buildJwtPayload(user));
  return { user: serializeUser(user), token };
};

export const getCurrentUserById = async (userId: string) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError("User not found", 404);
  }
  if (user.isBlocked) {
    throw new AppError(
      "Your account has been blocked. Please contact support.",
      403
    );
  }

  if (user.isEmailVerified === false) {
    throw new AppError(
      "Please verify your email address before signing in.",
      403
    );
  }
  return serializeUser(user);
};

export const requestPasswordReset = async (email: string) => {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  // Return generic success even if email does not exist to prevent account enumeration
  if (!user) {
    return {
      message:
        "If an account exists with that email, a 6-digit reset OTP has been sent.",
    };
  }

  const otp = String(Math.floor(100000 + Math.random() * 900000));
  user.resetPasswordOtpHash = hashOtp(otp);
  user.resetPasswordOtpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  await user.save();

  if (!env.IS_PROD) {
    console.log(`[DEV PASSWORD RESET OTP] ${normalizedEmail} => ${otp}`);
  }

  return {
    message:
      "If an account exists with that email, a 6-digit reset OTP has been sent.",
    ...(!env.IS_PROD ? { devOtp: otp } : {}),
  };
};

export const resetPasswordWithOtp = async (
  email: string,
  otp: string,
  newPassword: string
) => {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select(
    "+resetPasswordOtpHash +resetPasswordOtpExpiresAt"
  );

  if (
    !user ||
    !user.resetPasswordOtpHash ||
    !user.resetPasswordOtpExpiresAt ||
    user.resetPasswordOtpExpiresAt.getTime() < Date.now()
  ) {
    throw new AppError("Invalid or expired reset OTP", 400);
  }

  if (hashOtp(otp) !== user.resetPasswordOtpHash) {
    throw new AppError("Invalid or expired reset OTP", 400);
  }

  user.passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  user.resetPasswordOtpHash = undefined;
  user.resetPasswordOtpExpiresAt = undefined;
  await user.save();

  return { message: "Password reset successful. Please log in." };
};
