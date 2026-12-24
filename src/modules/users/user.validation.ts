import { z } from "zod";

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

export const updateMyAcademySchema = z.object({
  body: z.object({
    academyName: z.string().trim().min(2).max(100).optional(),
    academySlug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/,
        "Subdomain slug must be 3-40 lowercase letters, numbers, or hyphens"
      )
      .refine((val) => !RESERVED_SLUGS.has(val), {
        message: "This subdomain is reserved by ShikhaiBD",
      })
      .optional(),
    customDomain: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/,
        "Please enter a valid domain like youracademy.com"
      )
      .or(z.literal(""))
      .optional(),
    academyBrand: z
      .object({
        logoUrl: z.string().trim().max(500).optional(),
        bannerUrl: z.string().trim().max(500).optional(),
        tagline: z.string().trim().max(160).optional(),
        bio: z.string().trim().max(1000).optional(),
        address: z.string().trim().max(300).optional(),
        whatsapp: z.string().trim().max(30).optional(),
        facebookUrl: z.string().trim().max(300).optional(),
        youtubeUrl: z.string().trim().max(300).optional(),
      })
      .optional(),
    customSmtp: z
      .object({
        enabled: z.boolean().optional(),
        host: z.string().trim().max(200).optional().or(z.literal("")),
        port: z.coerce.number().int().min(1).max(65535).optional(),
        secure: z.boolean().optional(),
        user: z.string().trim().max(200).optional().or(z.literal("")),
        pass: z.string().max(200).optional().or(z.literal("")),
        fromEmail: z.string().trim().email().optional().or(z.literal("")),
        fromName: z.string().trim().max(120).optional().or(z.literal("")),
      })
      .optional(),
    paymentConfig: z
      .object({
        mode: z.enum(["platform", "custom"]).optional(),
        payoutMethod: z.enum(["bkash", "nagad", "bank"]).optional(),
        payoutAccountNumber: z.string().trim().max(80).optional().or(z.literal("")),
        payoutAccountName: z.string().trim().max(100).optional().or(z.literal("")),
        sslcommerz: z
          .object({
            storeId: z.string().trim().max(120).optional().or(z.literal("")),
            storePass: z.string().max(200).optional().or(z.literal("")),
            isLive: z.boolean().optional(),
          })
          .optional(),
        eps: z
          .object({
            baseUrl: z.string().trim().max(200).optional().or(z.literal("")),
            username: z.string().trim().max(160).optional().or(z.literal("")),
            password: z.string().max(200).optional().or(z.literal("")),
            hashKey: z.string().max(200).optional().or(z.literal("")),
            merchantId: z.string().trim().max(160).optional().or(z.literal("")),
            storeId: z.string().trim().max(160).optional().or(z.literal("")),
          })
          .optional(),
      })
      .optional(),
  }),
});

export const updateMyProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(80).optional(),
    phone: z.string().trim().min(8, "Please enter a valid phone number").max(20).optional().or(z.literal("")),
    avatar: z.string().trim().url("Avatar must be a valid URL").optional().or(z.literal("")),
    academicProfile: z
      .object({
        institutionName: z.string().trim().max(160).optional().or(z.literal("")),
        educationLevel: z
          .enum([
            "",
            "school",
            "ssc",
            "hsc",
            "undergraduate",
            "postgraduate",
            "professional",
          ])
          .optional(),
        guardianPhone: z.string().trim().max(24).optional().or(z.literal("")),
        educationHistory: z
          .array(
            z.object({
              level: z.enum(["SSC", "HSC", "Graduation", "Post-Graduation"]),
              institution: z.string().trim().max(160).optional().or(z.literal("")),
              groupOrSubject: z.string().trim().max(120).optional().or(z.literal("")),
              passingYear: z.string().trim().max(12).optional().or(z.literal("")),
            })
          )
          .max(6)
          .optional(),
      })
      .optional(),
  }),
});

export const changeMyPasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters")
      .max(100),
  }),
});

export const updateUserRoleSchema = z.object({
  body: z.object({
    role: z.enum(["student", "instructor", "moderator", "support", "admin"]),
  }),
});

export const toggleUserBlockSchema = z.object({
  body: z.object({
    isBlocked: z.boolean(),
  }),
});

export const createPlatformStaffSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
    email: z.string().trim().email("Please enter a valid email address"),
    phone: z.string().trim().min(8, "Please enter a valid phone number").max(20).optional().or(z.literal("")),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(100),
    role: z.enum(["admin", "moderator", "support"]),
  }),
});

export const createTeamMemberSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
    email: z.string().trim().email("Please enter a valid email address"),
    phone: z.string().trim().min(8, "Please enter a valid phone number").max(20).optional(),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(100),
    role: z.enum(["instructor", "moderator", "support"]),
  }),
});

export const updateTeamMemberSchema = z.object({
  body: z.object({
    role: z.enum(["instructor", "moderator", "support"]).optional(),
    isBlocked: z.boolean().optional(),
  }),
});
