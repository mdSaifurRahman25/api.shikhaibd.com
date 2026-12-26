import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import * as examService from "./exam.service.js";
import type { ExamMode } from "./exam.model.js";

// Owner / Staff Management Controllers
export const listManagerExams = asyncHandler(async (req: Request, res: Response) => {
  const exams = await examService.listManagerExams(req.user!);
  sendResponse(res, { message: "Academy exams fetched", data: exams });
});

export const createManagerExam = asyncHandler(async (req: Request, res: Response) => {
  const created = await examService.createManagerExam(req.user!, req.body);
  sendResponse(res, {
    statusCode: 201,
    message: "Exam created successfully",
    data: created,
  });
});

export const updateManagerExam = asyncHandler(async (req: Request, res: Response) => {
  const updated = await examService.updateManagerExam(
    req.user!,
    String(req.params.id),
    req.body
  );
  sendResponse(res, { message: "Exam updated successfully", data: updated });
});

export const deleteManagerExam = asyncHandler(async (req: Request, res: Response) => {
  const result = await examService.deleteManagerExam(
    req.user!,
    String(req.params.id)
  );
  sendResponse(res, { message: "Exam deleted successfully", data: result });
});

export const getManagerLeaderboard = asyncHandler(
  async (req: Request, res: Response) => {
    const data = await examService.getManagerExamLeaderboard(
      req.user!,
      String(req.params.id)
    );
    sendResponse(res, { message: "Merit list fetched", data });
  }
);

// Student Exam Controllers
export const listStudentExams = asyncHandler(async (req: Request, res: Response) => {
  const mode =
    req.query.mode === "module_quiz" || req.query.mode === "model_test"
      ? (req.query.mode as ExamMode)
      : undefined;
  const courseId =
    typeof req.query.courseId === "string" ? req.query.courseId : undefined;

  const exams = await examService.listStudentExams(req.user!.id, {
    mode,
    courseId,
  });
  sendResponse(res, { message: "Available exams fetched", data: exams });
});

export const startStudentExam = asyncHandler(async (req: Request, res: Response) => {
  const session = await examService.startStudentExamAttempt(
    req.user!.id,
    String(req.params.id)
  );
  sendResponse(res, { message: "Exam session started", data: session });
});

export const submitStudentExam = asyncHandler(async (req: Request, res: Response) => {
  const result = await examService.submitStudentExamAttempt(
    req.user!.id,
    String(req.params.id),
    req.body
  );
  sendResponse(res, { message: "Exam submitted & graded", data: result });
});

export const getStudentLeaderboard = asyncHandler(
  async (req: Request, res: Response) => {
    const data = await examService.getStudentExamLeaderboard(
      req.user!.id,
      String(req.params.id)
    );
    sendResponse(res, { message: "Leaderboard fetched", data });
  }
);
