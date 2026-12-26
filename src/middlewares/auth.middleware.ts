import type { NextFunction, Request, RequestHandler, Response } from "express";
import { User } from "../modules/users/user.model.js";
import { AppError } from "../utils/AppError.js";
import { extractTokenFromRequest, verifyAuthToken } from "../utils/jwt.js";
import type { UserRole } from "../types/common.types.js";

/**
 * Verifies the JWT from HttpOnly Cookie (Web) or Bearer Header (Mobile),
 * then loads the live user record to enforce `isBlocked` and fresh `role`.
 */
export const verifyToken: RequestHandler = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = extractTokenFromRequest(req);
    if (!token) {
      throw new AppError("Authentication required. Please log in.", 401);
    }

    const decoded = verifyAuthToken(token);
    const liveUser = await User.findById(decoded.id).select(
      "email role isBlocked academySlug tenantInstructorId"
    );

    if (!liveUser) {
      throw new AppError("User account no longer exists", 401);
    }

    if (liveUser.isBlocked) {
      throw new AppError(
        "Your account has been blocked. Please contact support.",
        403
      );
    }

    req.user = {
      id: liveUser._id.toString(),
      email: liveUser.email,
      role: liveUser.role,
      academySlug: liveUser.academySlug,
      tenantInstructorId: liveUser.tenantInstructorId?.toString(),
    };

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Role-Based Access Control (RBAC) middleware factory.
 * Blocks authenticated users whose role is not in `allowedRoles` with 403.
 */
export const verifyRole =
  (...allowedRoles: UserRole[]): RequestHandler =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError("Authentication required", 401));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          `Access denied. Required role: ${allowedRoles.join(" or ")}`,
          403
        )
      );
      return;
    }

    next();
  };

export const verifyAdmin = verifyRole("admin");
export const verifyInstructor = verifyRole("instructor", "admin");
export const verifyStudent = verifyRole("student", "admin");
export const verifyModerator = verifyRole("moderator", "instructor", "admin");
export const verifySupport = verifyRole("support", "admin");

/**
 * Strictly allows only the primary Academy Owner (instructor without a parent
 * `tenantInstructorId`) or a platform Super Admin. Prevents academy staff
 * teachers/moderators from modifying owner-only settings, team, payouts, or SMTP.
 */
export const verifyAcademyOwner: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    next(new AppError("Authentication required", 401));
    return;
  }

  const isOwner =
    req.user.role === "admin" ||
    (req.user.role === "instructor" && !req.user.tenantInstructorId);

  if (!isOwner) {
    next(
      new AppError(
        "Access denied. Only the Academy Owner can perform this action.",
        403
      )
    );
    return;
  }

  next();
};
