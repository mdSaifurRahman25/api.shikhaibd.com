import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../utils/AppError.js";
import { env } from "../config/env.js";

interface MongoErrorLike extends Error {
  code?: number;
  keyValue?: Record<string, unknown>;
  errors?: Record<string, { message: string }>;
  path?: string;
  value?: unknown;
}

export const errorHandler = (
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let statusCode = 500;
  let message = "Internal Server Error";
  let details: unknown;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    details = err.details;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = "Validation failed";
    details = err.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
  } else if (err.name === "ValidationError") {
    const mongoErr = err as MongoErrorLike;
    statusCode = 400;
    message = "Database validation failed";
    details = mongoErr.errors
      ? Object.values(mongoErr.errors).map((item) => item.message)
      : undefined;
  } else if (err.name === "CastError") {
    const mongoErr = err as MongoErrorLike;
    statusCode = 400;
    message = `Invalid value for ${mongoErr.path || "parameter"}`;
  } else if ((err as MongoErrorLike).code === 11000) {
    const mongoErr = err as MongoErrorLike;
    const field = mongoErr.keyValue ? Object.keys(mongoErr.keyValue)[0] : "field";
    statusCode = 409;
    message = `Duplicate value for ${field}`;
  } else if (err.name === "JsonWebTokenError") {
    statusCode = 401;
    message = "Invalid authentication token";
  } else if (err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Authentication token has expired";
  } else if (err.message) {
    message = err.message;
  }

  if (!env.IS_PROD || statusCode >= 500) {
    console.error(`[ERROR ${statusCode}]`, err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(details !== undefined ? { details } : {}),
    ...(!env.IS_PROD ? { stack: err.stack } : {}),
  });
};
