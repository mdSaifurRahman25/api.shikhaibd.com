import { OAuth2Client } from "google-auth-library";
import { fromNodeHeaders } from "better-auth/node";
import type { Request } from "express";
import { env } from "../../config/env.js";
import { getBetterAuth } from "../../config/betterAuth.js";
import { User } from "../users/user.model.js";
import { AppError } from "../../utils/AppError.js";
import { signAuthToken } from "../../utils/jwt.js";
import { serializeUser } from "./auth.service.js";

const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID || undefined);

interface VerifiedGoogleIdentity {
  email: string;
  name: string;
  googleId: string;
  avatar?: string;
}

interface GoogleTenantContext {
  tenantSlug?: string;
  tenantHost?: string;
}

const normalizeHost = (host: string): string =>
  host
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");

const resolveGoogleTenantScope = async (
  tenant?: GoogleTenantContext
): Promise<{ tenantScope: string; tenantInstructorId?: string }> => {
  const cleanSlug = tenant?.tenantSlug?.toLowerCase().trim();
  const cleanHost = tenant?.tenantHost ? normalizeHost(tenant.tenantHost) : "";

  if (!cleanSlug && !cleanHost) {
    return { tenantScope: "platform" };
  }

  const owner = cleanSlug
    ? await User.findOne({
        academySlug: cleanSlug,
        role: { $in: ["instructor", "admin"] },
        isBlocked: false,
      })
        .select("_id")
        .lean()
    : await User.findOne({
        customDomain: { $in: [cleanHost, `www.${cleanHost}`] },
        isCustomDomainVerified: true,
        role: { $in: ["instructor", "admin"] },
        isBlocked: false,
      })
        .select("_id")
        .lean();

  if (!owner) {
    throw new AppError("Academy portal not found", 404);
  }

  return {
    tenantScope: `tenant:${owner._id.toString()}`,
    tenantInstructorId: owner._id.toString(),
  };
};

const findOrCreateGoogleUser = async (
  identity: VerifiedGoogleIdentity,
  tenant?: GoogleTenantContext
) => {
  const normalizedEmail = identity.email.toLowerCase().trim();
  const { tenantScope, tenantInstructorId } =
    await resolveGoogleTenantScope(tenant);
  const isTenantSignup = tenantScope !== "platform";

  let user = await User.findOne({
    email: normalizedEmail,
    tenantScope,
  }).select("+passwordHash");

  if (user) {
    // Strict single-provider rule: block Google login/signup if email was registered manually
    const isManualEmailAccount =
      user.authProvider === "email" && Boolean(user.passwordHash) && !user.googleId;

    if (isManualEmailAccount) {
      throw new AppError(
        "This email is already registered with email and password. Please sign in using your email and password instead of Google.",
        409
      );
    }

    if (user.isBlocked) {
      throw new AppError(
        "Your account has been blocked. Please contact support.",
        403
      );
    }

    let modified = false;
    if (!user.googleId) {
      user.googleId = identity.googleId;
      modified = true;
    }
    if (user.authProvider !== "google") {
      user.authProvider = "google";
      modified = true;
    }
    if (!user.avatar && identity.avatar) {
      user.avatar = identity.avatar;
      modified = true;
    }
    if (!user.isEmailVerified) {
      user.isEmailVerified = true;
      modified = true;
    }
    if (modified) {
      await user.save();
    }
  } else {
    const displayName = identity.name.trim() || normalizedEmail.split("@")[0];

    user = await User.create({
      name: displayName,
      email: normalizedEmail,
      tenantScope,
      ...(tenantInstructorId ? { tenantInstructorId } : {}),
      isEmailVerified: true,
      googleId: identity.googleId,
      authProvider: "google",
      avatar: identity.avatar,
      role: isTenantSignup ? "student" : "instructor",
    });
  }

  const token = signAuthToken({
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    academySlug: user.academySlug,
    tenantInstructorId: user.tenantInstructorId?.toString(),
  });

  return { user: serializeUser(user), token };
};

/**
 * Bridges a verified Better Auth Google session into ShikhaiBD's Mongoose User + JWT.
 */
export const bridgeBetterAuthSessionToJwt = async (req: Request) => {
  const auth = getBetterAuth();
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session?.user?.email) {
    throw new AppError(
      "No active Better Auth session found. Please sign in with Google again.",
      401
    );
  }

  const body = (req.body || {}) as {
    tenantSlug?: unknown;
    tenantHost?: unknown;
  };
  const tenantSlug =
    typeof body.tenantSlug === "string" ? body.tenantSlug : undefined;
  const tenantHost =
    typeof body.tenantHost === "string" ? body.tenantHost : undefined;

  return findOrCreateGoogleUser(
    {
      email: session.user.email,
      name: session.user.name || session.user.email.split("@")[0],
      googleId: session.user.id,
      avatar: session.user.image ?? undefined,
    },
    { tenantSlug, tenantHost }
  );
};

/**
 * Direct Google ID Token verification (for Google One Tap / Mobile clients).
 */
export const verifyGoogleIdTokenAndLogin = async (idToken: string) => {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new AppError("Google OAuth is not configured on the server", 503);
  }

  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: env.GOOGLE_CLIENT_ID,
  });

  const payload = ticket.getPayload();
  if (!payload?.email || !payload.email_verified || !payload.sub) {
    throw new AppError("Invalid or unverified Google account", 401);
  }

  return findOrCreateGoogleUser({
    email: payload.email,
    name: payload.name || payload.email.split("@")[0],
    googleId: payload.sub,
    avatar: payload.picture,
  });
};
