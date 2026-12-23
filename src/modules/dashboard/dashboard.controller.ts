import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import * as dashboardService from "./dashboard.service.js";

export const getStudentDashboard = asyncHandler(
  async (req: Request, res: Response) => {
    const data = await dashboardService.getStudentDashboard(req.user!.id);
    return sendResponse(res, {
      statusCode: 200,
      message: "Student dashboard fetched successfully",
      data,
    });
  }
);

export const getInstructorDashboard = asyncHandler(
  async (req: Request, res: Response) => {
    const data = await dashboardService.getInstructorDashboard(req.user!);
    return sendResponse(res, {
      statusCode: 200,
      message: "Instructor dashboard fetched successfully",
      data,
    });
  }
);

export const getAdminDashboard = asyncHandler(
  async (_req: Request, res: Response) => {
    const data = await dashboardService.getAdminDashboard();
    return sendResponse(res, {
      statusCode: 200,
      message: "Admin dashboard fetched successfully",
      data,
    });
  }
);
