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
