import type { SortOrder } from "mongoose";
import { Course, type ICourse, type ICourseModule } from "./course.model.js";
import { User } from "../users/user.model.js";
import { AppError } from "../../utils/AppError.js";
import type {
  AuthenticatedUser,
  CourseLevel,
  PaginationMeta,
} from "../../types/common.types.js";

const slugify = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

/**
 * Strips private videoUrl / attachments from non-preview lessons on public endpoints
 * so unauthenticated or unpaid visitors cannot scrape paid course videos.
 */
const sanitizePublicCurriculum = (modules: ICourseModule[]) =>
  modules.map((mod) => ({
    title: mod.title,
    order: mod.order,
    lessons: mod.lessons.map((lesson) => ({
      title: lesson.title,
      durationMinutes: lesson.durationMinutes,
      isFreePreview: lesson.isFreePreview,
      ...(lesson.isFreePreview ? { videoUrl: lesson.videoUrl } : {}),
    })),
  }));

export interface ListCoursesParams {
  q?: string;
  category?: string;
  level?: CourseLevel;
  academySlug?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: "newest" | "price_asc" | "price_desc" | "popular";
  page?: number;
  limit?: number;
}

export const listPublishedCourses = async (params: ListCoursesParams) => {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(params.limit) || 9));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = { isPublished: true };

  if (params.q && params.q.trim()) {
    const regex = new RegExp(params.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ title: regex }, { description: regex }, { category: regex }];
  }

  if (params.category && params.category !== "all") {
    filter.category = new RegExp(`^${params.category.trim()}$`, "i");
  }

  if (params.level) {
    filter.level = params.level;
  }

  if (params.academySlug) {
    filter.academySlug = params.academySlug.toLowerCase().trim();
  }

  if (params.minPrice !== undefined || params.maxPrice !== undefined) {
    const priceRange: Record<string, number> = {};
    if (params.minPrice !== undefined) priceRange.$gte = Number(params.minPrice);
    if (params.maxPrice !== undefined) priceRange.$lte = Number(params.maxPrice);
    filter.price = priceRange;
  }

  const sortMap: Record<string, Record<string, SortOrder>> = {
    newest: { createdAt: -1 },
    price_asc: { price: 1, createdAt: -1 },
    price_desc: { price: -1, createdAt: -1 },
    popular: { enrolledCount: -1, createdAt: -1 },
  };
  const sortOption = sortMap[params.sort || "newest"] || sortMap.newest;

  const [courses, total, categories] = await Promise.all([
    Course.find(filter)
      .select("-modules.lessons.videoUrl -modules.lessons.textContent -modules.lessons.attachments")
      .populate("instructorId", "name avatar academyName academySlug")
      .sort(sortOption)
      .skip(skip)
      .limit(limit)
      .lean(),
    Course.countDocuments(filter),
    Course.distinct("category", { isPublished: true }),
  ]);

  const meta: PaginationMeta & { categories: string[] } = {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    categories,
  };

  return { courses, meta };
};

export const getCourseBySlug = async (slugOrId: string) => {
  const trimmed = slugOrId.trim();
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(trimmed);
  const query = isObjectId ? { _id: trimmed } : { slug: trimmed.toLowerCase() };

  const course = await Course.findOne(query)
    .populate("instructorId", "name avatar academyName academySlug academyBrand")
    .lean();

  if (!course) {
    throw new AppError("Course not found", 404);
  }

  return {
    ...course,
    remainingSeats: Math.max(0, course.seatLimit - course.enrolledCount),
    modules: sanitizePublicCurriculum(course.modules || []),
  };
};

export const getCoursesByAcademySlug = async (academySlug: string) => {
  const normalized = academySlug.toLowerCase().trim();
  const instructor = await User.findOne({
    academySlug: normalized,
    role: { $in: ["instructor", "admin"] },
    isBlocked: false,
  })
    .select(
      "name avatar academyName academySlug customDomain academyBrand subscriptionPlan"
    )
    .lean();

  if (!instructor) {
    throw new AppError("Academy not found", 404);
  }

  const courses = await Course.find({
    instructorId: instructor._id,
    isPublished: true,
  })
    .select("-modules.lessons.videoUrl -modules.lessons.textContent -modules.lessons.attachments")
    .sort({ createdAt: -1 })
    .lean();

  return { academy: instructor, courses };
};

export const getInstructorCourses = async (instructorId: string) => {
  return Course.find({ instructorId }).sort({ createdAt: -1 }).lean();
};

export const createCourse = async (
  actor: AuthenticatedUser,
  payload: Partial<ICourse>
) => {
  const baseSlug = slugify(payload.title || "course") || "course";
  const slugExists = await Course.findOne({ slug: baseSlug });
  const slug = slugExists
    ? `${baseSlug}-${Math.floor(1000 + Math.random() * 9000)}`
    : baseSlug;

  const course = await Course.create({
    ...payload,
    slug,
    instructorId: actor.id,
    academySlug: actor.academySlug,
  });

  return course;
};

export const updateCourse = async (
  courseId: string,
  actor: AuthenticatedUser,
  payload: Partial<ICourse>
) => {
  const course = await Course.findById(courseId);
  if (!course) {
    throw new AppError("Course not found", 404);
  }

  // Strict server-side ownership enforcement
  if (actor.role !== "admin" && course.instructorId.toString() !== actor.id) {
    throw new AppError("You do not have permission to edit this course", 403);
  }

  if (
    payload.seatLimit !== undefined &&
    payload.seatLimit < course.enrolledCount
  ) {
    throw new AppError(
      `Seat limit cannot be less than current enrolled count (${course.enrolledCount})`,
      400
    );
  }

  Object.assign(course, payload);
  await course.save();
  return course;
};

export const deleteCourse = async (
  courseId: string,
  actor: AuthenticatedUser
) => {
  const course = await Course.findById(courseId);
  if (!course) {
    throw new AppError("Course not found", 404);
  }

  // Strict server-side ownership enforcement
  if (actor.role !== "admin" && course.instructorId.toString() !== actor.id) {
    throw new AppError("You do not have permission to delete this course", 403);
  }

  await course.deleteOne();
  return { id: courseId };
};
