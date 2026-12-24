import { Router } from "express";
import { verifyToken, verifyRole } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  createAiKnowledgeSchema,
  publicSalesChatSchema,
  studentStudyChatSchema,
  updateAiKnowledgeSchema,
} from "./ai.validation.js";
import * as aiController from "./ai.controller.js";

const router = Router();

// Public Sales AI (shikhaibd.com Ask AI widget)
router.post(
  "/public/chat",
  validateRequest(publicSalesChatSchema),
  aiController.handlePublicSalesChat
);

// Student Portal AI Study Tutor (Text + Photo)
router.post(
  "/student/chat",
  verifyToken,
  validateRequest(studentStudyChatSchema),
  aiController.handleStudentStudyChat
);

// Super Admin Platform AI Brain & Captured Leads
router.get(
  "/admin/knowledge",
  verifyToken,
  verifyRole("admin", "moderator", "support"),
  aiController.handleAdminListKnowledge
);
router.post(
  "/admin/knowledge",
  verifyToken,
  verifyRole("admin", "moderator"),
  validateRequest(createAiKnowledgeSchema),
  aiController.handleAdminCreateKnowledge
);
router.patch(
  "/admin/knowledge/:id",
  verifyToken,
  verifyRole("admin", "moderator"),
  validateRequest(updateAiKnowledgeSchema),
  aiController.handleAdminUpdateKnowledge
);
router.delete(
  "/admin/knowledge/:id",
  verifyToken,
  verifyRole("admin", "moderator"),
  aiController.handleAdminDeleteKnowledge
);
router.get(
  "/admin/leads",
  verifyToken,
  verifyRole("admin", "moderator", "support"),
  aiController.handleAdminListLeads
);
router.patch(
  "/admin/leads/:id/resolve",
  verifyToken,
  verifyRole("admin", "moderator", "support"),
  aiController.handleAdminResolveLead
);

// Multi-Tenant Academy AI Brain & Student Queries (Owner / Teacher / Staff)
router.get(
  "/academy/knowledge",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  aiController.handleAcademyListKnowledge
);
router.post(
  "/academy/knowledge",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  validateRequest(createAiKnowledgeSchema),
  aiController.handleAcademyCreateKnowledge
);
router.patch(
  "/academy/knowledge/:id",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  validateRequest(updateAiKnowledgeSchema),
  aiController.handleAcademyUpdateKnowledge
);
router.delete(
  "/academy/knowledge/:id",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  aiController.handleAcademyDeleteKnowledge
);
router.get(
  "/academy/queries",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  aiController.handleAcademyListQueries
);
router.patch(
  "/academy/queries/:id/resolve",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  aiController.handleAcademyResolveQuery
);

export default router;
