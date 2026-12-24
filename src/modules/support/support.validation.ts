import { z } from "zod";

const imageListSchema = z
  .array(z.string().trim().url("Each attachment must be a valid image URL"))
  .max(6, "You can attach up to 6 images per message")
  .optional()
  .default([]);

export const createSupportTicketSchema = z.object({
  body: z.object({
    subject: z
      .string()
      .trim()
      .min(4, "Subject must be at least 4 characters")
      .max(150),
    category: z
      .enum(["billing", "technical", "custom_domain", "general"])
      .default("general"),
    message: z
      .string()
      .trim()
      .min(5, "Please describe your issue in at least 5 characters")
      .max(3000),
    images: imageListSchema,
  }),
});

export const replySupportTicketSchema = z.object({
  body: z.object({
    status: z.enum(["Open", "In Progress", "Resolved"]),
    adminReply: z
      .string()
      .trim()
      .min(1, "Reply message cannot be empty")
      .max(3000),
    images: imageListSchema,
  }),
});

export const followUpSupportTicketSchema = z.object({
  body: z.object({
    message: z
      .string()
      .trim()
      .min(1, "Message cannot be empty")
      .max(3000),
    images: imageListSchema,
  }),
});
