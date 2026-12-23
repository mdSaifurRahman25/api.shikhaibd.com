import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes.js";
import courseRoutes from "../modules/courses/course.routes.js";
import enrollmentRoutes from "../modules/enrollments/enrollment.routes.js";
import paymentRoutes from "../modules/payments/payment.routes.js";
import tenantRoutes from "../modules/tenants/tenant.routes.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/courses", courseRoutes);
router.use("/enrollments", enrollmentRoutes);
router.use("/payments", paymentRoutes);
router.use("/tenants", tenantRoutes);

export default router;
