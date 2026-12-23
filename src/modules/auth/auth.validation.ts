import { z } from "zod";

export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
    email: z.string().trim().email("Please enter a valid email address"),
    password: z
      .string()
      .min(6, "Password must be at least 6 characters")
      .max(100),
    phone: z.string().trim().min(8).max(20).optional(),
    role: z.enum(["student", "instructor"]).optional().default("student"),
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
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email("Please enter a valid email address"),
    password: z.string().min(1, "Password is required"),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().email("Please enter a valid email address"),
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().email("Please enter a valid email address"),
    otp: z.string().trim().length(6, "OTP must be 6 digits"),
    newPassword: z
      .string()
      .min(6, "New password must be at least 6 characters")
      .max(100),
  }),
});

export const googleIdTokenSchema = z.object({
  body: z.object({
    idToken: z.string().min(10, "Google ID token is required"),
  }),
});
