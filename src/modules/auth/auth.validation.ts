import { z } from "zod";

const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(100)
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter (A-Z)")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter (a-z)")
  .regex(/[0-9]/, "Password must contain at least one number (0-9)")
  .regex(
    /[^A-Za-z0-9]/,
    "Password must contain at least one special character (!@#$%^&*)"
  );

export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Full name must be at least 2 characters").max(80),
    email: z.string().trim().email("Please enter a valid email address"),
    phone: z
      .string()
      .trim()
      .min(8, "Please enter a valid phone number")
      .max(20),
    password: strongPasswordSchema,
    role: z.enum(["student", "instructor"]).optional().default("instructor"),
    academyName: z.string().trim().min(2).max(100).optional(),
    academySlug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Academy slug can only contain lowercase letters, numbers, and hyphens"
      )
      .min(3)
      .max(40)
      .optional(),
    tenantSlug: z.string().trim().toLowerCase().max(60).optional(),
    tenantHost: z.string().trim().toLowerCase().max(120).optional(),
  }),
});

export const verifyEmailSchema = z.object({
  body: z.object({
    email: z.string().trim().email("Please enter a valid email address"),
    otp: z.string().trim().length(6, "Verification code must be 6 digits"),
    tenantSlug: z.string().trim().toLowerCase().max(60).optional(),
    tenantHost: z.string().trim().toLowerCase().max(120).optional(),
  }),
});

export const resendVerificationSchema = z.object({
  body: z.object({
    email: z.string().trim().email("Please enter a valid email address"),
    tenantSlug: z.string().trim().toLowerCase().max(60).optional(),
    tenantHost: z.string().trim().toLowerCase().max(120).optional(),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email("Please enter a valid email address"),
    password: z.string().min(1, "Password is required"),
    tenantSlug: z.string().trim().toLowerCase().max(60).optional(),
    tenantHost: z.string().trim().toLowerCase().max(120).optional(),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().email("Please enter a valid email address"),
    tenantSlug: z.string().trim().toLowerCase().max(60).optional(),
    tenantHost: z.string().trim().toLowerCase().max(120).optional(),
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().email("Please enter a valid email address"),
    otp: z.string().trim().length(6, "OTP must be 6 digits"),
    newPassword: strongPasswordSchema,
    tenantSlug: z.string().trim().toLowerCase().max(60).optional(),
    tenantHost: z.string().trim().toLowerCase().max(120).optional(),
  }),
});

export const googleIdTokenSchema = z.object({
  body: z.object({
    idToken: z.string().min(10, "Google ID token is required"),
  }),
});
