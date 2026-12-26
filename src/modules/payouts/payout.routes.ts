import { Router } from "express";
import { z } from "zod";
import {
  verifyAcademyOwner,
  verifyRole,
  verifyToken,
} from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import * as payoutController from "./payout.controller.js";

const recordPayoutSchema = z.object({
  body: z.object({
    instructorId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid instructorId"),
    amountBDT: z.coerce.number().min(1, "Amount must be at least ৳1"),
    method: z.enum(["bkash", "nagad", "bank"]),
    accountNumber: z.string().trim().min(5).max(80),
    referenceId: z.string().trim().min(3).max(120),
    notes: z.string().trim().max(300).optional(),
  }),
});

const router = Router();

router.get(
  "/my",
  verifyToken,
  verifyAcademyOwner,
  payoutController.handleGetMyPayouts
);

router.get(
  "/admin/ledger",
  verifyToken,
  verifyRole("admin"),
  payoutController.handleGetAdminPayoutLedger
);

router.post(
  "/admin/disburse",
  verifyToken,
  verifyRole("admin"),
  validateRequest(recordPayoutSchema),
  payoutController.handleRecordDisbursement
);

export default router;
