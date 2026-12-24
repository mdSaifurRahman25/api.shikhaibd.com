import bcrypt from "bcryptjs";
import { User } from "./user.model.js";
import { Course } from "../courses/course.model.js";
import { AppError } from "../../utils/AppError.js";

export interface UpdateAcademyPayload {
  academyName?: string;
  academySlug?: string;
  customDomain?: string;
  academyBrand?: {
    logoUrl?: string;
    bannerUrl?: string;
    tagline?: string;
    bio?: string;
    whatsapp?: string;
    facebookUrl?: string;
    youtubeUrl?: string;
  };
}

export const updateMyAcademy = async (
  userId: string,
  payload: UpdateAcademyPayload
) => {
  const user = await User.findById(userId);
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

  await user.save();

  // Keep instructor's courses synced with latest academySlug
  if (user.academySlug) {
    await Course.updateMany(
      { instructorId: user._id },
      { $set: { academySlug: user.academySlug } }
    );
  }

  return User.findById(user._id)
    .select(
      "name email academyName academySlug customDomain isCustomDomainVerified academyBrand subscriptionPlan subscriptionStatus"
    )
    .lean();
};

export const listAllUsers = async () => {
  return User.find()
    .select(
      "name email phone role isBlocked academyName academySlug customDomain isCustomDomainVerified subscriptionPlan subscriptionStatus createdAt"
    )
    .sort({ createdAt: -1 })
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

  const normalizedEmail = payload.email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new AppError(
      "A user with this email already exists. Please use a different email.",
      409
    );
  }

  const passwordHash = await bcrypt.hash(payload.password, 10);
  const member = await User.create({
    name: payload.name.trim(),
    email: normalizedEmail,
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
