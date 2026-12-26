import { z } from "zod";

export const initSslCommerzSchema = z.object({
  body: z
    .object({
      paymentType: z
        .enum(["course_enrollment", "saas_subscription"])
        .default("course_enrollment"),
      courseId: z
        .string()
        .regex(/^[0-9a-fA-F]{24}$/, "Invalid course ID")
        .optional(),
      subscriptionPlan: z
        .enum(["exam_pro", "starter", "essential", "complete", "growth", "scale"])
        .optional(),
      customerPhone: z
        .string()
        .trim()
        .min(6, "Please provide a valid phone number")
        .max(20)
        .optional(),
      customerAddress: z.string().trim().max(200).optional(),
    })
    .superRefine((data, ctx) => {
      if (data.paymentType === "course_enrollment" && !data.courseId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["courseId"],
          message: "courseId is required for course enrollment payment",
        });
      }
      if (data.paymentType === "saas_subscription" && !data.subscriptionPlan) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["subscriptionPlan"],
          message: "subscriptionPlan is required for SaaS subscription payment",
        });
      }
    }),
});
