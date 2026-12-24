import { Router } from "express";
import { verifyToken, verifyRole } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { createAnnouncementSchema } from "./announcement.validation.js";
import * as announcementController from "./announcement.controller.js";

const router = Router();

router.get(
  "/student",
  verifyToken,
  verifyRole("student", "instructor", "moderator", "support", "admin"),
  announcementController.handleListStudentAnnouncements
);

router.get(
  "/academy",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  announcementController.handleListAcademyAnnouncements
);

router.post(
  "/",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  validateRequest(createAnnouncementSchema),
  announcementController.handleCreateAnnouncement
);

router.delete(
  "/:id",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  announcementController.handleDeleteAnnouncement
);

export default router;
