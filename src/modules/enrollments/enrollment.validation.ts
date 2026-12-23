import { z } from "zod";

export const createEnrollmentSchema = z.object({
  body: z.object({
    courseId: z.string().trim().min(12, "Valid courseId is required"),
  }),
});

export const updateEnrollmentStatusSchema = z.object({
  body: z.object({
    status: z.enum(["Approved", "Completed", "Cancelled"]),
  }),
});
