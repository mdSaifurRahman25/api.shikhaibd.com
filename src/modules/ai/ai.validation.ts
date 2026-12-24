import { z } from "zod";

const historySchema = z
  .array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string().trim().min(1).max(2000),
    })
  )
  .max(10)
  .optional();

export const publicSalesChatSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Please enter your name").max(80),
    email: z.string().trim().email("Please enter a valid email address"),
    phone: z
      .string()
      .trim()
      .min(8, "Please enter a valid phone number")
      .max(24),
    question: z
      .string()
      .trim()
      .min(2, "Please enter your question")
      .max(1500),
    history: historySchema,
  }),
});

export const studentStudyChatSchema = z.object({
  body: z.object({
    courseId: z.string().trim().optional().or(z.literal("")),
    question: z
      .string()
      .trim()
      .min(1, "Please enter your question")
      .max(1500),
    imageUrl: z.string().trim().url().optional().or(z.literal("")),
    history: historySchema,
  }),
});

export const createAiKnowledgeSchema = z.object({
  body: z.object({
    courseId: z.string().trim().optional().or(z.literal("")),
    topic: z.string().trim().min(2, "Topic is required").max(120),
    question: z.string().trim().min(3, "Question is required").max(500),
    answer: z.string().trim().min(3, "Answer is required").max(4000),
    tags: z.array(z.string().trim().max(40)).max(10).optional(),
  }),
});

export const updateAiKnowledgeSchema = z.object({
  body: z.object({
    courseId: z.string().trim().optional().or(z.literal("")),
    topic: z.string().trim().min(2).max(120).optional(),
    question: z.string().trim().min(3).max(500).optional(),
    answer: z.string().trim().min(3).max(4000).optional(),
    tags: z.array(z.string().trim().max(40)).max(10).optional(),
  }),
});
