import { z } from "zod";

const examQuestionInputSchema = z.object({
  question: z.string().trim().min(3, "Question text is required").max(1200),
  options: z
    .array(z.string().trim().min(1, "Option cannot be empty").max(400))
    .min(2, "At least 2 options are required")
    .max(6, "Maximum 6 options allowed"),
  correctOptionIndex: z.number().int().min(0).max(5),
  explanation: z.string().trim().max(1200).optional().default(""),
  topic: z.string().trim().max(120).optional().default(""),
});

export const createExamSchema = z.object({
  body: z.object({
    mode: z.enum(["module_quiz", "model_test"]).default("model_test"),
    title: z.string().trim().min(3, "Exam title is required").max(180),
    description: z.string().trim().max(1000).optional().default(""),
    category: z.string().trim().max(80).optional().default("General"),
    courseId: z
      .string()
      .regex(/^[0-9a-fA-F]{24}$/, "Invalid courseId")
      .optional()
      .or(z.literal("")),
    moduleIndex: z.number().int().min(0).optional(),
    durationMinutes: z.number().min(0).max(240).default(20),
    marksPerQuestion: z.number().min(0.5).max(10).default(1),
    negativeMarking: z.number().min(0).max(2).default(0),
    shuffleQuestions: z.boolean().default(true),
    maxAttempts: z.number().int().min(0).max(50).default(1),
    isPublished: z.boolean().default(true),
    questions: z
      .array(examQuestionInputSchema)
      .min(1, "Please add at least 1 MCQ question")
      .max(200),
  }),
});

export const updateExamSchema = z.object({
  body: createExamSchema.shape.body.partial(),
});

export const submitExamAttemptSchema = z.object({
  body: z.object({
    attemptId: z
      .string()
      .regex(/^[0-9a-fA-F]{24}$/, "Invalid attemptId")
      .optional(),
    answers: z
      .array(
        z.object({
          questionId: z.string().min(1),
          selectedOptionIndex: z.number().int().min(0).max(5).nullable(),
        })
      )
      .default([]),
    tabSwitchCount: z.number().int().min(0).max(100).optional().default(0),
    autoSubmitted: z.boolean().optional().default(false),
  }),
});
