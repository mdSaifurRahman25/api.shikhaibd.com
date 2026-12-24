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
    const range =
      typeof req.query.range === "string" ? req.query.range : undefined;
    const data = await dashboardService.getInstructorDashboard(
      req.user!,
      range
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Instructor dashboard fetched successfully",
      data,
    });
  }
);

export const getAdminDashboard = asyncHandler(
  async (req: Request, res: Response) => {
    const range =
      typeof req.query.range === "string" ? req.query.range : undefined;
    const data = await dashboardService.getAdminDashboard(range);
    return sendResponse(res, {
      statusCode: 200,
      message: "Admin dashboard fetched successfully",
      data,
    });
  }
);

export const getAdminBusinessAnalytics = asyncHandler(
  async (req: Request, res: Response) => {
    const businessId = String(req.params.businessId || "").trim();
    const range =
      typeof req.query.range === "string" ? req.query.range : undefined;
    const data = await dashboardService.getAdminBusinessAnalytics(
      businessId,
      range
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Business analytics fetched successfully",
      data,
    });
  }
);

export const getAcademyStudentAnalytics = asyncHandler(
  async (req: Request, res: Response) => {
    const studentId = String(req.params.studentId || "").trim();
    const data = await dashboardService.getAcademyStudentAnalytics(
      req.user!,
      studentId
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Student analytics fetched successfully",
      data,
    });
  }
);

export const getAcademyStaffAnalytics = asyncHandler(
  async (req: Request, res: Response) => {
    const memberId = String(req.params.memberId || "").trim();
    const data = await dashboardService.getAcademyStaffAnalytics(
      req.user!,
      memberId
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Team member activity fetched successfully",
      data,
    });
  }
);
