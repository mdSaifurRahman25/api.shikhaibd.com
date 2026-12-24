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
import { Enrollment } from "./enrollment.model.js";
import { generateCertificatePdfBuffer } from "./certificate.pdf.js";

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

export const handleDownloadCertificatePdf = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Authentication required", 401);

    const enrollment = await Enrollment.findById(String(req.params.id))
      .populate("studentId", "name email")
      .populate("courseId", "title slug")
      .populate("instructorId", "name academyName")
      .lean();

    if (!enrollment) {
      throw new AppError("Enrollment not found", 404);
    }

    const ownerStudentId =
      typeof enrollment.studentId === "object" && enrollment.studentId
        ? String((enrollment.studentId as { _id: unknown })._id)
        : String(enrollment.studentId);

    if (ownerStudentId !== req.user.id && req.user.role !== "admin") {
      throw new AppError("You do not have access to this certificate", 403);
    }

    if (enrollment.status !== "Completed") {
      throw new AppError(
        "Certificate unlocks once the course is marked as Completed.",
        400
      );
    }

    const studentName =
      typeof enrollment.studentId === "object" && enrollment.studentId
        ? (enrollment.studentId as { name?: string }).name || "Student"
        : "Student";
    const courseTitle =
      typeof enrollment.courseId === "object" && enrollment.courseId
        ? (enrollment.courseId as { title?: string }).title || "Course"
        : "Course";
    const instructorObj =
      typeof enrollment.instructorId === "object" && enrollment.instructorId
        ? (enrollment.instructorId as { name?: string; academyName?: string })
        : {};
    const academyName =
      instructorObj.academyName || instructorObj.name || "ShikhaiBD Academy";
    const instructorName = instructorObj.name || academyName;
    const certificateCode = `CERT-${enrollment._id.toString().slice(-8).toUpperCase()}`;

    const pdfBuffer = await generateCertificatePdfBuffer({
      certificateCode,
      studentName,
      courseTitle,
      academyName,
      instructorName,
      issuedAt: enrollment.completedAt || enrollment.updatedAt || new Date(),
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="ShikhaiBD-Certificate-${certificateCode}.pdf"`
    );
    res.status(200).send(pdfBuffer);
  }
);
