import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import { AppError } from "../../utils/AppError.js";
import {
  createCourse,
  createLessonComment,
  deleteCourse,
  getCourseBySlug,
  getCourseLearningContent,
  getCoursesByAcademySlug,
  getInstructorCourses,
  getLessonComments,
  listPublishedCourses,
  updateCourse,
} from "./course.service.js";
import type { CourseLevel } from "../../types/common.types.js";

export const getCourses = asyncHandler(async (req: Request, res: Response) => {
  const {
    q,
    category,
    level,
    academySlug,
    tenantHost,
    minPrice,
    maxPrice,
    sort,
    page,
    limit,
  } = req.query;

  const { courses, meta } = await listPublishedCourses({
    q: typeof q === "string" ? q : undefined,
    category: typeof category === "string" ? category : undefined,
    level: typeof level === "string" ? (level as CourseLevel) : undefined,
    academySlug: typeof academySlug === "string" ? academySlug : undefined,
    tenantHost: typeof tenantHost === "string" ? tenantHost : undefined,
    minPrice: minPrice !== undefined ? Number(minPrice) : undefined,
    maxPrice: maxPrice !== undefined ? Number(maxPrice) : undefined,
    sort:
      typeof sort === "string"
        ? (sort as "newest" | "price_asc" | "price_desc" | "popular")
        : "newest",
    page: page !== undefined ? Number(page) : 1,
    limit: limit !== undefined ? Number(limit) : 9,
  });

  sendResponse(res, {
    statusCode: 200,
    message: "Courses fetched successfully",
    data: courses,
    meta: meta as unknown as Record<string, unknown>,
  });
});

export const getSingleCourse = asyncHandler(
  async (req: Request, res: Response) => {
    const slug = String(req.params.slug || "");
    const academySlug =
      typeof req.query.academySlug === "string" ? req.query.academySlug : undefined;
    const tenantHost =
      typeof req.query.tenantHost === "string" ? req.query.tenantHost : undefined;
    const course = await getCourseBySlug(slug, { academySlug, tenantHost });

    sendResponse(res, {
      statusCode: 200,
      message: "Course details fetched successfully",
      data: course,
    });
  }
);

export const getAcademyCourses = asyncHandler(
  async (req: Request, res: Response) => {
    const academySlug = String(req.params.academySlug || "");
    const result = await getCoursesByAcademySlug(academySlug);

    sendResponse(res, {
      statusCode: 200,
      message: "Academy courses fetched successfully",
      data: result,
    });
  }
);

export const getMyInstructorCourses = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const courses = await getInstructorCourses(req.user.id);

    sendResponse(res, {
      statusCode: 200,
      message: "Instructor courses fetched successfully",
      data: courses,
    });
  }
);

export const handleCreateCourse = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const course = await createCourse(req.user, req.body);

    sendResponse(res, {
      statusCode: 201,
      message: "Course created successfully",
      data: course,
    });
  }
);

export const handleUpdateCourse = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const course = await updateCourse(String(req.params.id), req.user, req.body);

    sendResponse(res, {
      statusCode: 200,
      message: "Course updated successfully",
      data: course,
    });
  }
);

export const handleDeleteCourse = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const result = await deleteCourse(String(req.params.id), req.user);

    sendResponse(res, {
      statusCode: 200,
      message: "Course deleted successfully",
      data: result,
    });
  }
);

export const getCourseForLearning = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const course = await getCourseLearningContent(
      String(req.params.slug || ""),
      req.user
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Learning content unlocked successfully",
      data: course,
    });
  }
);

export const handleGetLessonComments = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const comments = await getLessonComments(
      String(req.params.courseId),
      String(req.params.lessonId),
      req.user
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Lesson comments fetched successfully",
      data: comments,
    });
  }
);

export const handleCreateLessonComment = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const comment = await createLessonComment(
      String(req.params.courseId),
      String(req.params.lessonId),
      req.user,
      req.body.content,
      req.body.parentCommentId
    );

    sendResponse(res, {
      statusCode: 201,
      message: "Comment posted successfully",
      data: comment,
    });
  }
);
