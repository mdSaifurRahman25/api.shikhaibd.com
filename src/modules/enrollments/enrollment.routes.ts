import { Router } from "express";
import {
  verifyAdmin,
  verifyModerator,
  verifyToken,
} from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  createEnrollmentSchema,
  updateEnrollmentStatusSchema,
} from "./enrollment.validation.js";
import {
  handleCancelMyEnrollment,
  handleCreateEnrollment,
  handleDownloadCertificatePdf,
  handleGetAllEnrollments,
  handleGetInstructorEnrollments,
  handleGetMyEnrollments,
  handleUpdateEnrollmentStatus,
} from "./enrollment.controller.js";

const router = Router();

// Student routes
router.post(
  "/",
  verifyToken,
  validateRequest(createEnrollmentSchema),
  handleCreateEnrollment
);
router.get("/my", verifyToken, handleGetMyEnrollments);
router.get("/:id/certificate", verifyToken, handleDownloadCertificatePdf);
router.patch("/:id/cancel", verifyToken, handleCancelMyEnrollment);

// Instructor / Moderator / Admin routes
router.get(
  "/instructor",
  verifyToken,
  verifyModerator,
  handleGetInstructorEnrollments
);
router.patch(
  "/:id/status",
  verifyToken,
  verifyModerator,
  validateRequest(updateEnrollmentStatusSchema),
  handleUpdateEnrollmentStatus
);

// Admin only
router.get("/", verifyToken, verifyAdmin, handleGetAllEnrollments);

export default router;
