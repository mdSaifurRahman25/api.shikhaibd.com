import { Router } from "express";
import * as dashboardController from "./dashboard.controller.js";
import { verifyToken } from "../../middlewares/auth.middleware.js";

const router = Router();

router.get("/student", verifyToken, dashboardController.getStudentDashboard);

export default router;
