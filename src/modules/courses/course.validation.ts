import { z } from "zod";

const lessonAttachmentSchema = z.object({
  title: z.string().trim().min(1).max(120),
  fileUrl: z.string().trim().url("Attachment URL must be valid"),
  fileType: z.string().trim().max(30).optional(),
});

const courseLessonSchema = z.object({
  title: z.string().trim().min(2).max(150),
  videoUrl: z.string().trim().url("Video URL must be valid").optional().or(z.literal("")),
  textContent: z.string().max(20000).optional().default(""),
  attachments: z.array(lessonAttachmentSchema).optional().default([]),
  durationMinutes: z.coerce.number().int().min(1).max(600).optional().default(10),
  isFreePreview: z.boolean().optional().default(false),
});

const courseModuleSchema = z.object({
  title: z.string().trim().min(2).max(150),
  order: z.coerce.number().int().min(1).optional().default(1),
  lessons: z.array(courseLessonSchema).optional().default([]),
});

export const createCourseSchema = z.object({
  body: z.object({
    title: z.string().trim().min(4, "Title must be at least 4 characters").max(160),
    description: z.string().trim().min(20, "Description must be at least 20 characters").max(5000),
    category: z.string().trim().min(2).max(60),
    level: z.enum(["beginner", "intermediate", "advanced"]).optional().default("beginner"),
    price: z.coerce.number().min(0, "Price cannot be negative"),
    seatLimit: z.coerce.number().int().min(0, "Seat limit cannot be negative").max(100000).optional().default(50),
    isUnlimitedSeats: z.boolean().optional().default(false),
    thumbnail: z.string().trim().url("Thumbnail must be a valid URL").optional(),
    targetAudience: z.array(z.string().trim().min(2).max(200)).max(15).optional().default([]),
    modules: z.array(courseModuleSchema).optional().default([]),
    isPublished: z.boolean().optional().default(true),
  }),
});

export const updateCourseSchema = z.object({
  body: z.object({
    title: z.string().trim().min(4).max(160).optional(),
    description: z.string().trim().min(20).max(5000).optional(),
    category: z.string().trim().min(2).max(60).optional(),
    level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
    price: z.coerce.number().min(0).optional(),
    seatLimit: z.coerce.number().int().min(0).max(100000).optional(),
    isUnlimitedSeats: z.boolean().optional(),
    thumbnail: z.string().trim().url().optional(),
    targetAudience: z.array(z.string().trim().min(2).max(200)).max(15).optional(),
    modules: z.array(courseModuleSchema).optional(),
    isPublished: z.boolean().optional(),
  }),
});

export const listCoursesQuerySchema = z.object({
  query: z.object({
    q: z.string().trim().max(120).optional(),
    category: z.string().trim().max(60).optional(),
    level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
    academySlug: z.string().trim().toLowerCase().max(60).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    sort: z.enum(["newest", "price_asc", "price_desc", "popular"]).optional().default("newest"),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(9),
  }),
});

export const createLessonCommentSchema = z.object({
  body: z.object({
    content: z
      .string()
      .trim()
      .min(2, "Comment must be at least 2 characters")
      .max(2000),
    parentCommentId: z
      .string()
      .regex(/^[0-9a-fA-F]{24}$/, "Invalid parent comment ID")
      .optional(),
  }),
});
