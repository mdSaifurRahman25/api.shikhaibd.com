import { z } from "zod";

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
      .min(10, "Please describe your issue in at least 10 characters")
      .max(3000),
  }),
});

export const replySupportTicketSchema = z.object({
  body: z.object({
    status: z.enum(["Open", "In Progress", "Resolved"]),
    adminReply: z
      .string()
      .trim()
      .min(2, "Reply message cannot be empty")
      .max(3000),
  }),
});
