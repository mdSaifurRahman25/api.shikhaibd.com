import { Router } from "express";
import * as userController from "./user.controller.js";
import { verifyToken, verifyRole } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  changeMyPasswordSchema,
  createPlatformStaffSchema,
  createTeamMemberSchema,
  toggleUserBlockSchema,
  updateMyAcademySchema,
  updateMyProfileSchema,
  updateTeamMemberSchema,
  updateUserRoleSchema,
} from "./user.validation.js";

const router = Router();

router.get(
  "/check-slug",
  verifyToken,
  userController.handleCheckAcademySlug
);

router.patch(
  "/me/profile",
  verifyToken,
  validateRequest(updateMyProfileSchema),
  userController.handleUpdateMyProfile
);

router.patch(
  "/me/password",
  verifyToken,
  validateRequest(changeMyPasswordSchema),
  userController.handleChangeMyPassword
);

router.patch(
  "/me/academy",
  verifyToken,
  verifyRole("instructor", "admin"),
  validateRequest(updateMyAcademySchema),
  userController.handleUpdateMyAcademy
);

// Academy Owner Team Management Routes
router.get(
  "/me/team",
  verifyToken,
  verifyRole("instructor", "admin"),
  userController.handleListMyTeam
);
router.post(
  "/me/team",
  verifyToken,
  verifyRole("instructor", "admin"),
  validateRequest(createTeamMemberSchema),
  userController.handleCreateMyTeamMember
);
router.patch(
  "/me/team/:memberId",
  verifyToken,
  verifyRole("instructor", "admin"),
  validateRequest(updateTeamMemberSchema),
  userController.handleUpdateMyTeamMember
);
router.delete(
  "/me/team/:memberId",
  verifyToken,
  verifyRole("instructor", "admin"),
  userController.handleDeleteMyTeamMember
);

// Admin User Management Routes
router.get("/", verifyToken, verifyRole("admin"), userController.handleListAllUsers);
router.post(
  "/platform-staff",
  verifyToken,
  verifyRole("admin"),
  validateRequest(createPlatformStaffSchema),
  userController.handleCreatePlatformStaff
);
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
