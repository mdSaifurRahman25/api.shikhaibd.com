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

const findOrCreateGoogleUser = async (identity: VerifiedGoogleIdentity) => {
  const normalizedEmail = identity.email.toLowerCase().trim();
  let user = await User.findOne({ email: normalizedEmail }).select(
    "+passwordHash"
  );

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
    const academyName = `${displayName} Academy`;
    const baseSlug =
      academyName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 32) || "academy";
    const slugTaken = await User.findOne({ academySlug: baseSlug }).lean();
    const academySlug = slugTaken
      ? `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`
      : baseSlug;

    user = await User.create({
      name: displayName,
      email: normalizedEmail,
      isEmailVerified: true,
      googleId: identity.googleId,
      authProvider: "google",
      avatar: identity.avatar,
      role: "instructor",
      academyName,
      academySlug,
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

  return findOrCreateGoogleUser({
    email: session.user.email,
    name: session.user.name || session.user.email.split("@")[0],
    googleId: session.user.id,
    avatar: session.user.image ?? undefined,
  });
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
