import { Router } from "express";
import * as userController from "./user.controller.js";
import { verifyToken, verifyRole } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { updateMyAcademySchema } from "./user.validation.js";

const router = Router();

router.patch(
  "/me/academy",
  verifyToken,
  verifyRole("instructor", "admin"),
  validateRequest(updateMyAcademySchema),
  userController.handleUpdateMyAcademy
);

export default router;
