import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { User, type IUser } from "../users/user.model.js";
import { AppError } from "../../utils/AppError.js";
import { signAuthToken } from "../../utils/jwt.js";
import {
  sendPasswordResetOtpEmail,
  sendVerificationOtpEmail,
  type EmailBrandContext,
} from "../../utils/mailer.js";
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
  academicProfile: user.academicProfile,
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
  tenantSlug?: string;
  tenantHost?: string;
}

const resolveTenantOwner = async (
  tenantSlug?: string,
  tenantHost?: string
): Promise<IUser | null> => {
  if (tenantSlug) {
    return User.findOne({
      academySlug: tenantSlug.toLowerCase().trim(),
      role: { $in: ["instructor", "admin"] },
      isBlocked: false,
    }).select("+customSmtp.passEncrypted");
  }
  if (tenantHost) {
    const cleanHost = tenantHost.toLowerCase().trim().split(":")[0];
    return User.findOne({
      customDomain: cleanHost,
      isCustomDomainVerified: true,
      isBlocked: false,
    }).select("+customSmtp.passEncrypted");
  }
  return null;
};

const buildTenantEmailBrand = (
  tenantOwner: IUser | null
): EmailBrandContext | undefined => {
  if (!tenantOwner) return undefined;
  return {
    brandName:
      tenantOwner.academyName?.trim() || `${tenantOwner.name.trim()} Academy`,
    replyTo: tenantOwner.email,
    customSmtp: tenantOwner.customSmtp,
  };
};

interface TenantContext {
  tenantSlug?: string;
  tenantHost?: string;
}

const resolveTenantScope = async (ctx?: TenantContext) => {
  const isTenant = Boolean(ctx?.tenantSlug || ctx?.tenantHost);
  if (!isTenant) {
    return {
      isTenant: false as const,
      tenantScope: "platform",
      tenantOwner: null as IUser | null,
    };
  }
  const tenantOwner = await resolveTenantOwner(ctx?.tenantSlug, ctx?.tenantHost);
  if (!tenantOwner) {
    throw new AppError("Academy portal not found", 404);
  }
  return {
    isTenant: true as const,
    tenantScope: tenantOwner._id.toString(),
    tenantOwner,
  };
};

export const registerUser = async (input: RegisterInput) => {
  const normalizedEmail = input.email.toLowerCase().trim();
  const { isTenant, tenantScope, tenantOwner } = await resolveTenantScope({
    tenantSlug: input.tenantSlug,
    tenantHost: input.tenantHost,
  });

  // Check uniqueness ONLY within this tenant namespace (platform vs specific academy)
  const existing = await User.findOne({
    email: normalizedEmail,
    tenantScope,
  }).select("+passwordHash");

  if (existing) {
    const isGoogleAccount =
      existing.authProvider === "google" ||
      (Boolean(existing.googleId) && !existing.passwordHash);

    if (isGoogleAccount) {
      throw new AppError(
        "This email is already registered with Google. Please click 'Continue with Google' to sign in.",
        409
      );
    }

    throw new AppError(
      "An account with this email already exists here. Please sign in with your email and password.",
      409
    );
  }

  // On a multi-tenant academy domain, public sign-up ALWAYS creates a tenant-scoped Student.
  // On app.shikhaibd.com, sign-up creates an Academy Owner (instructor).
  const role = isTenant
    ? "student"
    : input.role === "student"
      ? "student"
      : "instructor";

  let academySlug: string | undefined;
  let academyName: string | undefined;

  // Do NOT auto-generate a random subdomain on sign-up unless explicitly provided.
  // Academy owners configure their Academy Name, Address & custom Subdomain in the dashboard.
  if (role === "instructor" && input.academySlug) {
    const baseSlug = slugify(input.academySlug);
    if (baseSlug) {
      const slugTaken = await User.findOne({ academySlug: baseSlug });
      if (!slugTaken) {
        academySlug = baseSlug;
      }
    }
  }
  if (role === "instructor" && input.academyName?.trim()) {
    academyName = input.academyName.trim();
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
  const verificationOtp = String(Math.floor(100000 + Math.random() * 900000));

  const user = await User.create({
    name: input.name.trim(),
    email: normalizedEmail,
    tenantScope,
    isEmailVerified: false,
    emailVerifyOtpHash: hashOtp(verificationOtp),
    emailVerifyOtpExpiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
    phone: input.phone?.trim(),
    passwordHash,
    authProvider: "email",
    role,
    tenantInstructorId: tenantOwner ? tenantOwner._id : undefined,
    academyName,
    academySlug,
  });

  try {
    await sendVerificationOtpEmail(
      normalizedEmail,
      user.name,
      verificationOtp,
      buildTenantEmailBrand(tenantOwner)
    );
  } catch (mailError) {
    // Roll back unverified account creation if SMTP delivery fails
    await User.deleteOne({ _id: user._id });
    throw mailError;
  }

  return {
    user: serializeUser(user),
    requiresEmailVerification: true,
  };
};

export const verifyEmailWithOtp = async (
  email: string,
  otp: string,
  tenantContext?: TenantContext
) => {
  const normalizedEmail = email.toLowerCase().trim();
  const { tenantScope } = await resolveTenantScope(tenantContext);
  const user = await User.findOne({
    email: normalizedEmail,
    tenantScope,
  }).select("+emailVerifyOtpHash +emailVerifyOtpExpiresAt");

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

export const resendEmailVerificationOtp = async (
  email: string,
  tenantContext?: TenantContext
) => {
  const normalizedEmail = email.toLowerCase().trim();
  const { tenantScope, tenantOwner } = await resolveTenantScope(tenantContext);
  const user = await User.findOne({ email: normalizedEmail, tenantScope });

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

  await sendVerificationOtpEmail(
    normalizedEmail,
    user.name,
    verificationOtp,
    buildTenantEmailBrand(tenantOwner)
  );

  return {
    message: "A new 6-digit verification code has been sent to your email.",
  };
};

export const loginUser = async (
  email: string,
  password: string,
  tenantContext?: TenantContext
) => {
  const normalizedEmail = email.toLowerCase().trim();
  const { isTenant, tenantScope, tenantOwner } = await resolveTenantScope(
    tenantContext
  );

  // Look up user strictly inside their namespace (platform OR specific academy)
  let user = await User.findOne({
    email: normalizedEmail,
    tenantScope,
  }).select("+passwordHash");

  // On a tenant domain, also allow the academy owner themselves or a global demo student
  if (!user && isTenant && tenantOwner) {
    user = await User.findOne({
      email: normalizedEmail,
      $or: [
        { _id: tenantOwner._id },
        { tenantScope: "platform", role: "student" },
      ],
    }).select("+passwordHash");
  }

  if (!user) {
    throw new AppError("Invalid email or password", 401);
  }

  if (
    user.authProvider === "google" ||
    (!user.passwordHash && Boolean(user.googleId))
  ) {
    throw new AppError(
      "This account was created with Google. Please click 'Continue with Google' to sign in.",
      400
    );
  }

  if (!user.passwordHash) {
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

export const requestPasswordReset = async (
  email: string,
  tenantContext?: TenantContext
) => {
  const normalizedEmail = email.toLowerCase().trim();
  const { tenantScope, tenantOwner } = await resolveTenantScope(tenantContext);
  const user = await User.findOne({
    email: normalizedEmail,
    tenantScope,
  }).select("+passwordHash");

  // Return generic success even if email does not exist to prevent account enumeration
  if (!user) {
    return {
      message:
        "If an account exists with that email, a 6-digit reset OTP has been sent.",
    };
  }

  if (
    user.authProvider === "google" ||
    (!user.passwordHash && Boolean(user.googleId))
  ) {
    throw new AppError(
      "This account was created with Google and does not use a manual password. Please sign in with Google.",
      400
    );
  }

  const otp = String(Math.floor(100000 + Math.random() * 900000));
  user.resetPasswordOtpHash = hashOtp(otp);
  user.resetPasswordOtpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  await user.save();

  await sendPasswordResetOtpEmail(
    normalizedEmail,
    user.name,
    otp,
    buildTenantEmailBrand(tenantOwner)
  );

  return {
    message:
      "If an account exists with that email, a 6-digit reset OTP has been sent.",
  };
};

export const resetPasswordWithOtp = async (
  email: string,
  otp: string,
  newPassword: string,
  tenantContext?: TenantContext
) => {
  const normalizedEmail = email.toLowerCase().trim();
  const { tenantScope } = await resolveTenantScope(tenantContext);
  const user = await User.findOne({
    email: normalizedEmail,
    tenantScope,
  }).select("+resetPasswordOtpHash +resetPasswordOtpExpiresAt");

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
