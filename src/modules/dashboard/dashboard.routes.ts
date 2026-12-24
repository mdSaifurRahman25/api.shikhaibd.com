import { Router } from "express";
import * as dashboardController from "./dashboard.controller.js";
import { verifyToken, verifyRole } from "../../middlewares/auth.middleware.js";

const router = Router();

router.get("/student", verifyToken, dashboardController.getStudentDashboard);
router.get(
  "/instructor",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  dashboardController.getInstructorDashboard
);
router.get(
  "/instructor/students/:studentId",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  dashboardController.getAcademyStudentAnalytics
);
router.get(
  "/instructor/staff/:memberId",
  verifyToken,
  verifyRole("instructor", "admin"),
  dashboardController.getAcademyStaffAnalytics
);
router.get(
  "/admin",
  verifyToken,
  verifyRole("admin"),
  dashboardController.getAdminDashboard
);
router.get(
  "/admin/businesses/:businessId",
  verifyToken,
  verifyRole("admin"),
  dashboardController.getAdminBusinessAnalytics
);

export default router;
