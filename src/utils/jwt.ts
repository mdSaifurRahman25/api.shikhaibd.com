import jwt, { type SignOptions } from "jsonwebtoken";
import type { Request, Response } from "express";
import { env } from "../config/env.js";
import type { AuthenticatedUser } from "../types/common.types.js";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const signAuthToken = (payload: AuthenticatedUser): string => {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
};

export const verifyAuthToken = (token: string): AuthenticatedUser => {
  const decoded = jwt.verify(token, env.JWT_SECRET) as AuthenticatedUser;
  return {
    id: decoded.id,
    email: decoded.email,
    role: decoded.role,
    academySlug: decoded.academySlug,
    tenantInstructorId: decoded.tenantInstructorId,
  };
};

export const setAuthCookie = (res: Response, token: string): void => {
  res.cookie(env.COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.IS_PROD,
    sameSite: "lax",
    domain: env.IS_PROD && env.COOKIE_DOMAIN ? env.COOKIE_DOMAIN : undefined,
    maxAge: SEVEN_DAYS_MS,
    path: "/",
  });
};

export const clearAuthCookie = (res: Response): void => {
  res.clearCookie(env.COOKIE_NAME, {
    httpOnly: true,
    secure: env.IS_PROD,
    sameSite: "lax",
    domain: env.IS_PROD && env.COOKIE_DOMAIN ? env.COOKIE_DOMAIN : undefined,
    path: "/",
  });
};

/**
 * Supports BOTH Web (HttpOnly Cookie) and Mobile (Authorization: Bearer <token>).
 */
export const extractTokenFromRequest = (req: Request): string | null => {
  const cookieToken = req.cookies?.[env.COOKIE_NAME];
  if (typeof cookieToken === "string" && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken.length > 0) {
      return bearerToken;
    }
  }

  return null;
};
