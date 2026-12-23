import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import { AppError } from "../../utils/AppError.js";
import {
  cancelOwnPendingEnrollment,
  createEnrollment,
  getAllEnrollments,
  getInstructorEnrollments,
  getStudentEnrollments,
  updateEnrollmentStatusByStaff,
} from "./enrollment.service.js";

export const handleCreateEnrollment = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const enrollment = await createEnrollment(req.user, req.body.courseId);

    sendResponse(res, {
      statusCode: 201,
      message: "Enrollment created successfully",
      data: enrollment,
    });
  }
);

export const handleGetMyEnrollments = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const enrollments = await getStudentEnrollments(req.user.id);

    sendResponse(res, {
      statusCode: 200,
      message: "Your enrollments fetched successfully",
      data: enrollments,
    });
  }
);

export const handleGetInstructorEnrollments = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const enrollments = await getInstructorEnrollments(req.user);

    sendResponse(res, {
      statusCode: 200,
      message: "Instructor enrollments fetched successfully",
      data: enrollments,
    });
  }
);

export const handleGetAllEnrollments = asyncHandler(
  async (_req: Request, res: Response) => {
    const enrollments = await getAllEnrollments();

    sendResponse(res, {
      statusCode: 200,
      message: "All enrollments fetched successfully",
      data: enrollments,
    });
  }
);

export const handleCancelMyEnrollment = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const enrollment = await cancelOwnPendingEnrollment(
      String(req.params.id),
      req.user.id
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Enrollment cancelled",
      data: enrollment,
    });
  }
);

export const handleUpdateEnrollmentStatus = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const enrollment = await updateEnrollmentStatusByStaff(
      String(req.params.id),
      req.user,
      req.body.status
    );

    sendResponse(res, {
      statusCode: 200,
      message: `Enrollment status updated to ${req.body.status}`,
      data: enrollment,
    });
  }
);
