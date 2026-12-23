import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes.js";
import courseRoutes from "../modules/courses/course.routes.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/courses", courseRoutes);

export default router;