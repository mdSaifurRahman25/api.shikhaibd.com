import { Router } from "express";
import { verifyInstructor, verifyToken } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  createCourseSchema,
  createLessonCommentSchema,
  listCoursesQuerySchema,
  updateCourseSchema,
} from "./course.validation.js";
import {
  getAcademyCourses,
  getCourseForLearning,
  getCourses,
  getMyInstructorCourses,
  getSingleCourse,
  handleCreateCourse,
  handleCreateLessonComment,
  handleDeleteCourse,
  handleGetLessonComments,
  handleUpdateCourse,
} from "./course.controller.js";

const router = Router();

// Public course catalog & multi-tenant academy storefront
router.get("/", validateRequest(listCoursesQuerySchema), getCourses);
router.get("/academy/:academySlug", getAcademyCourses);

// Instructor / Admin course management (ownership enforced in service)
router.get("/instructor/my", verifyToken, verifyInstructor, getMyInstructorCourses);
router.post(
  "/",
  verifyToken,
  verifyInstructor,
  validateRequest(createCourseSchema),
  handleCreateCourse
);
router.patch(
  "/:id",
  verifyToken,
  verifyInstructor,
  validateRequest(updateCourseSchema),
  handleUpdateCourse
);
router.delete("/:id", verifyToken, verifyInstructor, handleDeleteCourse);

// Gated Learning Content & Lesson Q&A Comments (enrolled students / instructor / admin)
router.get("/:slug/learn", verifyToken, getCourseForLearning);
router.get(
  "/:courseId/lessons/:lessonId/comments",
  verifyToken,
  handleGetLessonComments
);
router.post(
  "/:courseId/lessons/:lessonId/comments",
  verifyToken,
  validateRequest(createLessonCommentSchema),
  handleCreateLessonComment
);

// Dynamic slug route MUST come after static routes like /instructor/my
router.get("/:slug", getSingleCourse);

export default router;
