import { Router } from "express";
import aiRoutes from "../modules/ai/ai.routes.js";
import announcementRoutes from "../modules/announcements/announcement.routes.js";
import authRoutes from "../modules/auth/auth.routes.js";
import cmsRoutes from "../modules/cms/cms.routes.js";
import courseRoutes from "../modules/courses/course.routes.js";
import dashboardRoutes from "../modules/dashboard/dashboard.routes.js";
import enrollmentRoutes from "../modules/enrollments/enrollment.routes.js";
import examRoutes from "../modules/exams/exam.routes.js";
import paymentRoutes from "../modules/payments/payment.routes.js";
import payoutRoutes from "../modules/payouts/payout.routes.js";
import supportRoutes from "../modules/support/support.routes.js";
import tenantRoutes from "../modules/tenants/tenant.routes.js";
import uploadRoutes from "../modules/uploads/upload.routes.js";
import userRoutes from "../modules/users/user.routes.js";

const router = Router();

router.use("/ai", aiRoutes);
router.use("/announcements", announcementRoutes);
router.use("/auth", authRoutes);
router.use("/cms", cmsRoutes);
router.use("/courses", courseRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/enrollments", enrollmentRoutes);
router.use("/exams", examRoutes);
router.use("/payments", paymentRoutes);
router.use("/payouts", payoutRoutes);
router.use("/support", supportRoutes);
router.use("/tenants", tenantRoutes);
router.use("/uploads", uploadRoutes);
router.use("/users", userRoutes);

export default router;
