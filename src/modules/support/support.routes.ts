import { Router } from "express";
import * as supportController from "./support.controller.js";
import { verifyToken, verifyRole } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  createSupportTicketSchema,
  followUpSupportTicketSchema,
  replySupportTicketSchema,
} from "./support.validation.js";

const router = Router();

router.post(
  "/",
  verifyToken,
  validateRequest(createSupportTicketSchema),
  supportController.createTicket
);
router.get("/my", verifyToken, supportController.getMyTickets);
router.post(
  "/:id/messages",
  verifyToken,
  validateRequest(followUpSupportTicketSchema),
  supportController.addFollowUp
);
router.get(
  "/academy",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  supportController.getAcademyTickets
);
router.patch(
  "/academy/:id/reply",
  verifyToken,
  verifyRole("instructor", "moderator", "support", "admin"),
  validateRequest(replySupportTicketSchema),
  supportController.replyAcademyTicket
);
router.get(
  "/",
  verifyToken,
  verifyRole("admin", "support"),
  supportController.getAllTickets
);
router.patch(
  "/:id/reply",
  verifyToken,
  verifyRole("admin", "support"),
  validateRequest(replySupportTicketSchema),
  supportController.replyTicket
);

export default router;
