import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import { AppError } from "../../utils/AppError.js";
import { User } from "../users/user.model.js";
import { Course } from "../courses/course.model.js";

const RESERVED_SUBDOMAINS = new Set([
  "www",
  "app",
  "api",
  "webbackend",
  "admin",
  "mail",
  "ftp",
]);

export const resolveTenantByHost = asyncHandler(
  async (req: Request, res: Response) => {
    const rawHost = String(req.query.host || "")
      .toLowerCase()
      .trim()
      .split(":")[0];

    if (!rawHost) {
      throw new AppError("host query parameter is required", 400);
    }

    let instructor = null;

    // 1. Check *.shikhaibd.com or *.localhost subdomain
    const subdomainMatch =
      rawHost.match(/^([a-z0-9-]+)\.shikhaibd\.com$/i) ||
      rawHost.match(/^([a-z0-9-]+)\.localhost$/i);

    if (subdomainMatch && !RESERVED_SUBDOMAINS.has(subdomainMatch[1])) {
      instructor = await User.findOne({
        academySlug: subdomainMatch[1].toLowerCase(),
        role: { $in: ["instructor", "admin"] },
        isBlocked: false,
      })
        .select(
          "name avatar academyName academySlug customDomain isCustomDomainVerified academyBrand subscriptionPlan"
        )
        .lean();
    } else {
      // 2. Otherwise match white-label custom domain (e.g. jahangirkabir.com)
      const cleanDomain = rawHost.replace(/^www\./, "");
      instructor = await User.findOne({
        customDomain: cleanDomain,
        role: { $in: ["instructor", "admin"] },
        isBlocked: false,
      })
        .select(
          "name avatar academyName academySlug customDomain isCustomDomainVerified academyBrand subscriptionPlan"
        )
        .lean();
    }

    if (!instructor) {
      throw new AppError("Tenant academy not found for this domain", 404);
    }

    const courses = await Course.find({
      instructorId: instructor._id,
      isPublished: true,
    })
      .select(
        "-modules.lessons.videoUrl -modules.lessons.textContent -modules.lessons.attachments"
      )
      .sort({ createdAt: -1 })
      .lean();

    sendResponse(res, {
      statusCode: 200,
      message: "Tenant academy resolved",
      data: { academy: instructor, courses },
    });
  }
);
