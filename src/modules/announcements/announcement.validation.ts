import { z } from "zod";

export const createAnnouncementSchema = z.object({
  body: z.object({
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(160, "Title cannot exceed 160 characters"),
    message: z
      .string()
      .trim()
      .min(5, "Message must be at least 5 characters")
      .max(3000, "Message cannot exceed 3000 characters"),
    courseId: z.string().trim().optional().or(z.literal("")),
    priority: z.enum(["normal", "important"]).optional().default("normal"),
  }),
});
