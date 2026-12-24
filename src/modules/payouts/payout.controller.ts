import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import * as payoutService from "./payout.service.js";

export const handleGetMyPayouts = asyncHandler(
  async (req: Request, res: Response) => {
    const ownerId = req.user!.tenantInstructorId || req.user!.id;
    const summary = await payoutService.getMyPayoutSummary(ownerId);
    return sendResponse(res, {
      statusCode: 200,
      message: "Payout summary fetched successfully",
      data: summary,
    });
  }
);

export const handleGetAdminPayoutLedger = asyncHandler(
  async (_req: Request, res: Response) => {
    const data = await payoutService.getAdminPayoutLedger();
    return sendResponse(res, {
      statusCode: 200,
      message: "Admin payout ledger fetched successfully",
      data,
    });
  }
);

export const handleRecordDisbursement = asyncHandler(
  async (req: Request, res: Response) => {
    const payout = await payoutService.recordAdminDisbursement(
      req.user!.id,
      req.body
    );
    return sendResponse(res, {
      statusCode: 201,
      message: "Disbursement recorded successfully",
      data: payout,
    });
  }
);
