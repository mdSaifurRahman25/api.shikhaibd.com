import bcrypt from "bcryptjs";
import { getPlanLimits } from "../../config/planLimits.js";
import { User } from "./user.model.js";
import { Course } from "../courses/course.model.js";
import { seedNewAcademyStarterKit } from "../cms/cms.service.js";
import { AppError } from "../../utils/AppError.js";
import { encryptSecret } from "../../utils/crypto.js";

export interface UpdateAcademyPayload {
  academyName?: string;
  academySlug?: string;
  customDomain?: string;
  academyBrand?: {
    logoUrl?: string;
    bannerUrl?: string;
    tagline?: string;
    bio?: string;
    address?: string;
    whatsapp?: string;
    facebookUrl?: string;
    youtubeUrl?: string;
  };
  customSmtp?: {
    enabled?: boolean;
    host?: string;
    port?: number;
    secure?: boolean;
    user?: string;
    pass?: string;
    fromEmail?: string;
    fromName?: string;
  };
  paymentConfig?: {
    mode?: "platform" | "custom";
    payoutMethod?: "bkash" | "nagad" | "bank";
    payoutAccountNumber?: string;
    payoutAccountName?: string;
    sslcommerz?: {
      storeId?: string;
      storePass?: string;
      isLive?: boolean;
    };
    eps?: {
      baseUrl?: string;
      username?: string;
      password?: string;
      hashKey?: string;
      merchantId?: string;
      storeId?: string;
    };
  };
}

const RESERVED_SLUGS = new Set([
  "www",
  "app",
  "api",
  "admin",
  "webbackend",
  "mail",
  "support",
  "blog",
  "docs",
  "status",
]);

export const checkAcademySlugAvailability = async (
  rawSlug: string,
  currentUserId?: string
) => {
  const slug = rawSlug.trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug)) {
    return {
      slug,
      available: false,
      reason:
        "Use 3–40 lowercase letters, numbers, or hyphens (cannot start or end with a hyphen).",
    };
  }
  if (RESERVED_SLUGS.has(slug)) {
    return {
      slug,
      available: false,
      reason: "This subdomain is reserved by ShikhaiBD.",
    };
  }

  const query: Record<string, unknown> = { academySlug: slug };
  if (currentUserId) {
    query._id = { $ne: currentUserId };
  }
  const existing = await User.findOne(query).select("_id").lean();

  if (existing) {
    return {
      slug,
      available: false,
      reason: "This subdomain is already taken. Please try a different name.",
    };
  }

  return {
    slug,
    available: true,
    reason: `${slug}.shikhaibd.com is available!`,
  };
};

export const updateMyProfile = async (
  userId: string,
  payload: {
    name?: string;
    phone?: string;
    avatar?: string;
    academicProfile?: {
      institutionName?: string;
      educationLevel?:
        | ""
        | "school"
        | "ssc"
        | "hsc"
        | "undergraduate"
        | "postgraduate"
        | "professional";
      guardianPhone?: string;
      educationHistory?: {
        level: "SSC" | "HSC" | "Graduation" | "Post-Graduation";
        institution?: string;
        groupOrSubject?: string;
        passingYear?: string;
      }[];
    };
  }
) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError("User not found", 404);
  }

  if (payload.name !== undefined) user.name = payload.name.trim();
  if (payload.phone !== undefined) user.phone = payload.phone.trim() || undefined;
  if (payload.avatar !== undefined) user.avatar = payload.avatar.trim() || undefined;
  if (payload.academicProfile !== undefined) {
    user.academicProfile = {
      institutionName: payload.academicProfile.institutionName?.trim() || undefined,
      educationLevel: payload.academicProfile.educationLevel ?? "",
      guardianPhone: payload.academicProfile.guardianPhone?.trim() || undefined,
      educationHistory: (payload.academicProfile.educationHistory ?? []).map(
        (item) => ({
          level: item.level,
          institution: item.institution?.trim() || undefined,
          groupOrSubject: item.groupOrSubject?.trim() || undefined,
          passingYear: item.passingYear?.trim() || undefined,
        })
      ),
    };
  }

  await user.save();
  return User.findById(user._id)
    .select(
      "name email phone avatar academicProfile role academyName academySlug customDomain isCustomDomainVerified subscriptionPlan subscriptionStatus"
    )
    .lean();
};

export const changeMyPassword = async (
  userId: string,
  payload: { currentPassword: string; newPassword: string }
) => {
  const user = await User.findById(userId).select("+passwordHash");
  if (!user) {
    throw new AppError("User not found", 404);
  }
  if (!user.passwordHash) {
    throw new AppError(
      "Your account uses Google Sign-In. Please set a password via Forgot Password first.",
      400
    );
  }

  const isMatch = await bcrypt.compare(payload.currentPassword, user.passwordHash);
  if (!isMatch) {
    throw new AppError("Current password is incorrect.", 400);
  }

  user.passwordHash = await bcrypt.hash(payload.newPassword, 10);
  await user.save();
  return { updated: true };
};

export const updateMyAcademy = async (
  userId: string,
  payload: UpdateAcademyPayload
) => {
  const user = await User.findById(userId).select(
    "+customSmtp.passEncrypted +paymentConfig.sslcommerz.storePassEncrypted +paymentConfig.eps.passwordEncrypted +paymentConfig.eps.hashKeyEncrypted"
  );
  if (!user) {
    throw new AppError("User not found", 404);
  }

  if (payload.academySlug && payload.academySlug !== user.academySlug) {
    const slugTaken = await User.findOne({
      academySlug: payload.academySlug,
      _id: { $ne: user._id },
    }).lean();
    if (slugTaken) {
      throw new AppError("This subdomain slug is already taken", 409);
    }
    user.academySlug = payload.academySlug;
  }

  if (payload.customDomain !== undefined) {
    const cleanedDomain = payload.customDomain.trim().toLowerCase();
    if (cleanedDomain) {
      const domainTaken = await User.findOne({
        customDomain: cleanedDomain,
        _id: { $ne: user._id },
      }).lean();
      if (domainTaken) {
        throw new AppError("This custom domain is already connected to another academy", 409);
      }
      if (cleanedDomain !== user.customDomain) {
        user.customDomain = cleanedDomain;
        user.isCustomDomainVerified = false;
      }
    } else {
      user.customDomain = undefined;
      user.isCustomDomainVerified = false;
    }
  }

  if (payload.academyName !== undefined) {
    user.academyName = payload.academyName;
  }

  if (payload.academyBrand) {
    user.academyBrand = {
      ...(user.academyBrand || {}),
      ...payload.academyBrand,
    };
  }

  if (payload.customSmtp) {
    const existingSmtp = user.customSmtp || { enabled: false };
    user.customSmtp = {
      enabled:
        payload.customSmtp.enabled !== undefined
          ? payload.customSmtp.enabled
          : existingSmtp.enabled,
      host:
        payload.customSmtp.host !== undefined
          ? payload.customSmtp.host.trim()
          : existingSmtp.host,
      port:
        payload.customSmtp.port !== undefined
          ? Number(payload.customSmtp.port) || 587
          : existingSmtp.port || 587,
      secure:
        payload.customSmtp.secure !== undefined
          ? payload.customSmtp.secure
          : existingSmtp.secure,
      user:
        payload.customSmtp.user !== undefined
          ? payload.customSmtp.user.trim()
          : existingSmtp.user,
      passEncrypted:
        payload.customSmtp.pass && payload.customSmtp.pass.trim().length > 0
          ? encryptSecret(payload.customSmtp.pass.trim())
          : existingSmtp.passEncrypted,
      fromEmail:
        payload.customSmtp.fromEmail !== undefined
          ? payload.customSmtp.fromEmail.trim()
          : existingSmtp.fromEmail,
      fromName:
        payload.customSmtp.fromName !== undefined
          ? payload.customSmtp.fromName.trim()
          : existingSmtp.fromName,
    };
  }

  if (payload.paymentConfig) {
    const existingPay = user.paymentConfig || { mode: "platform" as const };
    const existingSsl = existingPay.sslcommerz || {};
    const existingEps = existingPay.eps || {};

    user.paymentConfig = {
      mode: payload.paymentConfig.mode ?? existingPay.mode ?? "platform",
      payoutMethod:
        payload.paymentConfig.payoutMethod !== undefined
          ? payload.paymentConfig.payoutMethod
          : existingPay.payoutMethod,
      payoutAccountNumber:
        payload.paymentConfig.payoutAccountNumber !== undefined
          ? payload.paymentConfig.payoutAccountNumber.trim()
          : existingPay.payoutAccountNumber,
      payoutAccountName:
        payload.paymentConfig.payoutAccountName !== undefined
          ? payload.paymentConfig.payoutAccountName.trim()
          : existingPay.payoutAccountName,
      sslcommerz: payload.paymentConfig.sslcommerz
        ? {
            storeId:
              payload.paymentConfig.sslcommerz.storeId !== undefined
                ? payload.paymentConfig.sslcommerz.storeId.trim()
                : existingSsl.storeId,
            storePassEncrypted:
              payload.paymentConfig.sslcommerz.storePass &&
              payload.paymentConfig.sslcommerz.storePass.trim().length > 0
                ? encryptSecret(payload.paymentConfig.sslcommerz.storePass.trim())
                : existingSsl.storePassEncrypted,
            isLive:
              payload.paymentConfig.sslcommerz.isLive !== undefined
                ? payload.paymentConfig.sslcommerz.isLive
                : existingSsl.isLive,
          }
        : existingSsl,
      eps: payload.paymentConfig.eps
        ? {
            baseUrl:
              payload.paymentConfig.eps.baseUrl !== undefined
                ? payload.paymentConfig.eps.baseUrl.trim()
                : existingEps.baseUrl,
            username:
              payload.paymentConfig.eps.username !== undefined
                ? payload.paymentConfig.eps.username.trim()
                : existingEps.username,
            passwordEncrypted:
              payload.paymentConfig.eps.password &&
              payload.paymentConfig.eps.password.trim().length > 0
                ? encryptSecret(payload.paymentConfig.eps.password.trim())
                : existingEps.passwordEncrypted,
            hashKeyEncrypted:
              payload.paymentConfig.eps.hashKey &&
              payload.paymentConfig.eps.hashKey.trim().length > 0
                ? encryptSecret(payload.paymentConfig.eps.hashKey.trim())
                : existingEps.hashKeyEncrypted,
            merchantId:
              payload.paymentConfig.eps.merchantId !== undefined
                ? payload.paymentConfig.eps.merchantId.trim()
                : existingEps.merchantId,
            storeId:
              payload.paymentConfig.eps.storeId !== undefined
                ? payload.paymentConfig.eps.storeId.trim()
                : existingEps.storeId,
          }
        : existingEps,
    };
  }

  await user.save();

  // Keep instructor's courses synced with latest academySlug & auto-seed starter kit once
  if (user.academySlug) {
    await Course.updateMany(
      { instructorId: user._id },
      { $set: { academySlug: user.academySlug } }
    );
    await seedNewAcademyStarterKit(user._id);
  }

  return User.findById(user._id)
    .select(
      "name email academyName academySlug customDomain isCustomDomainVerified academyBrand customSmtp paymentConfig subscriptionPlan subscriptionStatus"
    )
    .lean();
};

export const listAllUsers = async () => {
  // Super Admin governance scope:
  // - Platform team (admin, moderator, support)
  // - Multi-tenant Academy Owners (tenantScope: "platform", role: "instructor")
  // - Multi-tenant Academy Support/Moderators (for credential recovery & support governance)
  // Excludes tenant students and tenant teachers (privately managed by each academy).
  return User.find({
    $or: [
      {
        tenantScope: "platform",
        role: { $in: ["admin", "moderator", "support", "instructor"] },
      },
      {
        tenantScope: { $ne: "platform" },
        role: { $in: ["moderator", "support"] },
      },
    ],
  })
    .select(
      "name email phone role tenantScope tenantInstructorId isBlocked academyName academySlug customDomain isCustomDomainVerified subscriptionPlan subscriptionStatus createdAt"
    )
    .populate("tenantInstructorId", "academyName academySlug")
    .sort({ createdAt: -1 })
    .lean();
};

export const createPlatformStaff = async (payload: {
  name: string;
  email: string;
  phone?: string;
  password: string;
  role: "admin" | "moderator" | "support";
}) => {
  const normalizedEmail = payload.email.toLowerCase().trim();
  const existing = await User.findOne({
    email: normalizedEmail,
    tenantScope: "platform",
  })
    .select("_id")
    .lean();

  if (existing) {
    throw new AppError(
      "A platform account with this email already exists.",
      409
    );
  }

  const passwordHash = await bcrypt.hash(payload.password, 10);
  const created = await User.create({
    name: payload.name.trim(),
    email: normalizedEmail,
    phone: payload.phone?.trim() || undefined,
    passwordHash,
    authProvider: "email",
    isEmailVerified: true,
    role: payload.role,
    tenantScope: "platform",
    isBlocked: false,
  });

  return User.findById(created._id)
    .select(
      "name email phone role tenantScope isBlocked createdAt"
    )
    .lean();
};

export const updateUserRole = async (
  targetUserId: string,
  role: "student" | "instructor" | "moderator" | "support" | "admin",
  actorId: string
) => {
  if (targetUserId === actorId && role !== "admin") {
    throw new AppError("You cannot remove your own admin role", 400);
  }

  const user = await User.findByIdAndUpdate(
    targetUserId,
    { $set: { role } },
    { new: true }
  )
    .select("name email role isBlocked academyName academySlug")
    .lean();

  if (!user) {
    throw new AppError("User not found", 404);
  }
  return user;
};

export const toggleUserBlock = async (
  targetUserId: string,
  isBlocked: boolean,
  actorId: string
) => {
  if (targetUserId === actorId && isBlocked) {
    throw new AppError("You cannot block your own admin account", 400);
  }

  const user = await User.findByIdAndUpdate(
    targetUserId,
    { $set: { isBlocked } },
    { new: true }
  )
    .select("name email role isBlocked")
    .lean();

  if (!user) {
    throw new AppError("User not found", 404);
  }
  return user;
};

export const verifyUserCustomDomain = async (targetUserId: string) => {
  const user = await User.findById(targetUserId);
  if (!user) {
    throw new AppError("User not found", 404);
  }
  if (!user.customDomain) {
    throw new AppError("User has not configured a custom domain", 400);
  }

  user.isCustomDomainVerified = true;
  await user.save();
  return {
    _id: user._id,
    customDomain: user.customDomain,
    isCustomDomainVerified: user.isCustomDomainVerified,
  };
};

// Academy Owner Team Management (Teachers, Moderators, Support Staff)
export const listMyTeamMembers = async (ownerId: string) => {
  return User.find({
    tenantInstructorId: ownerId,
    role: { $in: ["instructor", "moderator", "support"] },
  })
    .select("name email phone role isBlocked createdAt")
    .sort({ createdAt: -1 })
    .lean();
};

export interface CreateTeamMemberPayload {
  name: string;
  email: string;
  phone?: string;
  password: string;
  role: "instructor" | "moderator" | "support";
}

export const createMyTeamMember = async (
  ownerId: string,
  payload: CreateTeamMemberPayload
) => {
  const owner = await User.findById(ownerId);
  if (!owner) {
    throw new AppError("Academy owner not found", 404);
  }
  if (owner.tenantInstructorId) {
    throw new AppError(
      "Only the academy owner can add team members",
      403
    );
  }
  if (!owner.academyName || !owner.academySlug) {
    throw new AppError(
      "Please set up your Academy Name and Subdomain before adding team members.",
      400
    );
  }

  // Enforce SaaS plan staff seat limit (platform admins bypass)
  if (owner.role !== "admin") {
    const limits = getPlanLimits(owner.subscriptionPlan);
    const currentStaffCount = await User.countDocuments({
      tenantInstructorId: owner._id,
      role: { $in: ["instructor", "moderator", "support"] },
    });
    if (currentStaffCount >= limits.maxStaffSeats) {
      throw new AppError(
        limits.maxStaffSeats === 0
          ? `Team & staff seats are not included on the ${limits.label} plan. Upgrade to Growth or Scale to add teachers & moderators.`
          : `Your ${limits.label} plan allows up to ${limits.maxStaffSeats} team staff members. Please upgrade to add more.`,
        403
      );
    }
  }

  const normalizedEmail = payload.email.toLowerCase().trim();
  const tenantScope = owner._id.toString();
  const existing = await User.findOne({
    email: normalizedEmail,
    tenantScope,
  }).lean();
  if (existing) {
    throw new AppError(
      "A user with this email already exists in your academy.",
      409
    );
  }

  const passwordHash = await bcrypt.hash(payload.password, 10);
  const member = await User.create({
    name: payload.name.trim(),
    email: normalizedEmail,
    tenantScope,
    phone: payload.phone?.trim(),
    passwordHash,
    authProvider: "email",
    isEmailVerified: true,
    role: payload.role,
    tenantInstructorId: owner._id,
  });

  return {
    _id: member._id,
    name: member.name,
    email: member.email,
    phone: member.phone,
    role: member.role,
    isBlocked: member.isBlocked,
    createdAt: member.createdAt,
  };
};

export const updateMyTeamMember = async (
  ownerId: string,
  memberId: string,
  payload: { role?: "instructor" | "moderator" | "support"; isBlocked?: boolean }
) => {
  const member = await User.findOne({
    _id: memberId,
    tenantInstructorId: ownerId,
  });
  if (!member) {
    throw new AppError("Team member not found in your academy", 404);
  }

  if (payload.role !== undefined) member.role = payload.role;
  if (payload.isBlocked !== undefined) member.isBlocked = payload.isBlocked;
  await member.save();

  return {
    _id: member._id,
    name: member.name,
    email: member.email,
    phone: member.phone,
    role: member.role,
    isBlocked: member.isBlocked,
    createdAt: member.createdAt,
  };
};

export const deleteMyTeamMember = async (ownerId: string, memberId: string) => {
  const deleted = await User.findOneAndDelete({
    _id: memberId,
    tenantInstructorId: ownerId,
  }).lean();
  if (!deleted) {
    throw new AppError("Team member not found in your academy", 404);
  }
  return { deletedId: memberId };
};
