import type { SortOrder } from "mongoose";
import { getPlanLimits } from "../../config/planLimits.js";
import { Course, type ICourse, type ICourseModule } from "./course.model.js";
import { LessonComment } from "./lessonComment.model.js";
import { Enrollment } from "../enrollments/enrollment.model.js";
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
      ...(lesson.isFreePreview
        ? {
            videoUrl: lesson.videoUrl,
            textContent: lesson.textContent,
            attachments: lesson.attachments || [],
          }
        : {}),
    })),
  }));

export interface ListCoursesParams {
  q?: string;
  category?: string;
  level?: CourseLevel;
  academySlug?: string;
  tenantHost?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: "newest" | "price_asc" | "price_desc" | "popular";
  page?: number;
  limit?: number;
}

const normalizeHost = (host: string): string =>
  host
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");

const resolveTenantOwner = async (
  academySlug?: string,
  tenantHost?: string
) => {
  const cleanSlug = academySlug?.toLowerCase().trim();
  const cleanHost = tenantHost ? normalizeHost(tenantHost) : "";

  if (!cleanSlug && !cleanHost) return null;

  if (cleanSlug) {
    return User.findOne({
      academySlug: cleanSlug,
      role: { $in: ["instructor", "admin"] },
      isBlocked: false,
    })
      .select("_id name academyName academySlug customDomain")
      .lean();
  }

  return User.findOne({
    customDomain: { $in: [cleanHost, `www.${cleanHost}`] },
    isCustomDomainVerified: true,
    role: { $in: ["instructor", "admin"] },
    isBlocked: false,
  })
    .select("_id name academyName academySlug customDomain")
    .lean();
};

export const listPublishedCourses = async (params: ListCoursesParams) => {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(params.limit) || 9));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = { isPublished: true };
  const categoryFilter: Record<string, unknown> = { isPublished: true };
  let academyName: string | undefined;

  if (params.academySlug || params.tenantHost) {
    const tenantOwner = await resolveTenantOwner(
      params.academySlug,
      params.tenantHost
    );
    if (!tenantOwner) {
      return {
        courses: [],
        meta: {
          page,
          limit,
          total: 0,
          totalPages: 1,
          categories: [],
          academyName: undefined,
        },
      };
    }

    filter.instructorId = tenantOwner._id;
    categoryFilter.instructorId = tenantOwner._id;
    academyName = tenantOwner.academyName?.trim() || tenantOwner.name;
  }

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
    Course.distinct("category", categoryFilter),
  ]);

  const meta: PaginationMeta & { categories: string[]; academyName?: string } = {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    categories,
    ...(academyName ? { academyName } : {}),
  };

  return { courses, meta };
};

export const getCourseBySlug = async (
  slugOrId: string,
  tenantScope?: { academySlug?: string; tenantHost?: string }
) => {
  const trimmed = slugOrId.trim();
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(trimmed);
  const query = isObjectId ? { _id: trimmed } : { slug: trimmed.toLowerCase() };

  const course = await Course.findOne(query)
    .populate("instructorId", "name avatar academyName academySlug academyBrand")
    .lean();

  if (!course) {
    throw new AppError("Course not found", 404);
  }

  if (tenantScope?.academySlug || tenantScope?.tenantHost) {
    const tenantOwner = await resolveTenantOwner(
      tenantScope.academySlug,
      tenantScope.tenantHost
    );
    const courseOwnerId =
      typeof course.instructorId === "object" &&
      course.instructorId &&
      "_id" in course.instructorId
        ? String((course.instructorId as { _id: unknown })._id)
        : String(course.instructorId);

    if (!tenantOwner || courseOwnerId !== tenantOwner._id.toString()) {
      throw new AppError("Course not found in this academy", 404);
    }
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
  const ownerId = actor.tenantInstructorId || actor.id;
  const owner = await User.findById(ownerId)
    .select("academyName academySlug role subscriptionPlan")
    .lean();

  if (actor.role !== "admin" && (!owner?.academyName || !owner?.academySlug)) {
    throw new AppError(
      "Please set up your Academy Name and Subdomain in Academy & Domain settings before creating a course.",
      400
    );
  }

  // Enforce SaaS plan course quota (admin bypasses for platform demos/management)
  if (actor.role !== "admin") {
    const limits = getPlanLimits(owner?.subscriptionPlan);
    if (limits.maxCourses !== null) {
      const existingCount = await Course.countDocuments({
        instructorId: ownerId,
      });
      if (existingCount >= limits.maxCourses) {
        throw new AppError(
          `Your ${limits.label} plan allows up to ${limits.maxCourses} course${limits.maxCourses === 1 ? "" : "s"}. Please upgrade your plan to publish more courses.`,
          403
        );
      }
    }
  }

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

  // Enterprise Protection: Once a course has even 1 paid/enrolled student,
  // academy owners cannot delete it (only Platform Super Admin can override if an academy leaves).
  if (actor.role !== "admin") {
    const hasSoldEnrollment = await Enrollment.exists({
      courseId: course._id,
      status: { $in: ["Paid", "Approved", "Completed"] },
    });

    if (hasSoldEnrollment || course.enrolledCount > 0) {
      throw new AppError(
        "This course cannot be deleted because at least one student has already enrolled/paid. Please Unpublish it instead to hide it from new students.",
        409
      );
    }
  }

  await course.deleteOne();
  return { id: courseId };
};

/**
 * Verifies that the authenticated user is allowed to view full paid course lessons
 * and participate in lesson Q&A comments.
 */
const assertCourseLearningAccess = async (
  course: { _id: { toString(): string }; instructorId: { toString(): string } },
  actor: AuthenticatedUser
) => {
  if (actor.role === "admin") return;

  const effectiveInstructorId =
    actor.role === "moderator" && actor.tenantInstructorId
      ? actor.tenantInstructorId
      : actor.id;

  if (course.instructorId.toString() === effectiveInstructorId) return;

  const enrollment = await Enrollment.findOne({
    studentId: actor.id,
    courseId: course._id.toString(),
    status: { $in: ["Paid", "Approved", "Completed"] },
  }).lean();

  if (!enrollment) {
    throw new AppError(
      "Enroll and complete payment to unlock full video lessons, notes, and Q&A.",
      403
    );
  }
};

export const getCourseLearningContent = async (
  slugOrId: string,
  actor: AuthenticatedUser
) => {
  const trimmed = slugOrId.trim();
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(trimmed);
  const query = isObjectId ? { _id: trimmed } : { slug: trimmed.toLowerCase() };

  const course = await Course.findOne(query)
    .populate("instructorId", "name avatar academyName academySlug")
    .lean();

  if (!course) {
    throw new AppError("Course not found", 404);
  }

  const rawInstructorId =
    typeof course.instructorId === "object" && "_id" in course.instructorId
      ? course.instructorId._id
      : course.instructorId;

  await assertCourseLearningAccess(
    { _id: course._id, instructorId: rawInstructorId },
    actor
  );

  return course;
};

export const getLessonComments = async (
  courseId: string,
  lessonId: string,
  actor: AuthenticatedUser
) => {
  const course = await Course.findById(courseId).select("_id instructorId").lean();
  if (!course) {
    throw new AppError("Course not found", 404);
  }

  await assertCourseLearningAccess(course, actor);

  return LessonComment.find({ courseId, lessonId })
    .populate("userId", "name role avatar")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
};

export const createLessonComment = async (
  courseId: string,
  lessonId: string,
  actor: AuthenticatedUser,
  content: string,
  parentCommentId?: string
) => {
  const course = await Course.findById(courseId).select("_id instructorId").lean();
  if (!course) {
    throw new AppError("Course not found", 404);
  }

  await assertCourseLearningAccess(course, actor);

  const comment = await LessonComment.create({
    courseId,
    lessonId,
    userId: actor.id,
    content,
    ...(parentCommentId ? { parentCommentId } : {}),
  });

  return LessonComment.findById(comment._id)
    .populate("userId", "name role avatar")
    .lean();
};
