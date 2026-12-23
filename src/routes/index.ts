import { Router } from "express";
import courseRoutes from "../modules/courses/course.routes.js";

const router = Router();

router.use("/courses", courseRoutes);

export default router;