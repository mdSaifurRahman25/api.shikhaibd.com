import { Router } from "express";
import * as userController from "./user.controller.js";
import { verifyToken, verifyRole } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  toggleUserBlockSchema,
  updateMyAcademySchema,
  updateUserRoleSchema,
} from "./user.validation.js";

const router = Router();

router.patch(
  "/me/academy",
  verifyToken,
  verifyRole("instructor", "admin"),
  validateRequest(updateMyAcademySchema),
  userController.handleUpdateMyAcademy
);

// Admin User Management Routes
router.get("/", verifyToken, verifyRole("admin"), userController.handleListAllUsers);
router.patch(
  "/:id/role",
  verifyToken,
  verifyRole("admin"),
  validateRequest(updateUserRoleSchema),
  userController.handleUpdateUserRole
);
router.patch(
  "/:id/block",
  verifyToken,
  verifyRole("admin"),
  validateRequest(toggleUserBlockSchema),
  userController.handleToggleUserBlock
);
router.patch(
  "/:id/verify-domain",
  verifyToken,
  verifyRole("admin"),
  userController.handleVerifyCustomDomain
);

export default router;
