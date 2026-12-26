import { Router } from "express";
import { verifyModerator, verifyToken } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import * as examController from "./exam.controller.js";
import {
  createExamSchema,
  submitExamAttemptSchema,
  updateExamSchema,
} from "./exam.validation.js";

const router = Router();

// Owner & Academy Staff (Moderator / Instructor / Admin) management routes
router.get("/manage", verifyToken, verifyModerator, examController.listManagerExams);
router.post(
  "/manage",
  verifyToken,
  verifyModerator,
  validateRequest(createExamSchema),
  examController.createManagerExam
);
router.patch(
  "/manage/:id",
  verifyToken,
  verifyModerator,
  validateRequest(updateExamSchema),
  examController.updateManagerExam
);
router.delete(
  "/manage/:id",
  verifyToken,
  verifyModerator,
  examController.deleteManagerExam
);
router.get(
  "/manage/:id/leaderboard",
  verifyToken,
  verifyModerator,
  examController.getManagerLeaderboard
);

// Authenticated Student routes
router.get("/student", verifyToken, examController.listStudentExams);
router.post("/:id/start", verifyToken, examController.startStudentExam);
router.post(
  "/:id/submit",
  verifyToken,
  validateRequest(submitExamAttemptSchema),
  examController.submitStudentExam
);
router.get("/:id/leaderboard", verifyToken, examController.getStudentLeaderboard);

export default router;
