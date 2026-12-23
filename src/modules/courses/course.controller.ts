import { Request, Response, NextFunction } from "express";
import { Course } from "./course.model.js";

export const getCourses = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const courses = await Course.find().sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: courses });
  } catch (error) {
    next(error);
  }
};