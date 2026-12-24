import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import { AppError } from "../../utils/AppError.js";
import * as uploadService from "./upload.service.js";

const ALLOWED_FOLDERS = new Set([
  "thumbnails",
  "avatars",
  "academies",
  "general",
]);

export const handleUploadImage = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.file || !req.file.buffer) {
      throw new AppError("Please select an image file to upload", 400);
    }

    const rawFolder = String(req.body?.folder || req.query?.folder || "general")
      .toLowerCase()
      .trim();
    const folder = (
      ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : "general"
    ) as "thumbnails" | "avatars" | "academies" | "general";

    const result = await uploadService.uploadImageToCloudinary(
      req.file.buffer,
      folder
    );

    return sendResponse(res, {
      statusCode: 201,
      message: "Image uploaded successfully",
      data: result,
    });
  }
);

export const handleInitBunnyVideo = asyncHandler(
  async (req: Request, res: Response) => {
    const title = String(req.body?.title || "ShikhaiBD Lesson Video");
    const result = await uploadService.initBunnyStreamUpload(title);

    return sendResponse(res, {
      statusCode: 201,
      message: "Video upload initialized",
      data: result,
    });
  }
);

export const handleUploadVideo = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.file || !req.file.buffer) {
      throw new AppError("Please select a video file to upload", 400);
    }

    const title = String(req.body?.title || req.file.originalname || "Lesson Video");
    const result = await uploadService.uploadVideoFile(req.file.buffer, title);

    return sendResponse(res, {
      statusCode: 201,
      message: "Video uploaded successfully",
      data: result,
    });
  }
);

export const handleUploadDocument = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.file || !req.file.buffer) {
      throw new AppError("Please select a document file to upload", 400);
    }

    const result = await uploadService.uploadDocumentFile(
      req.file.buffer,
      req.file.originalname
    );

    return sendResponse(res, {
      statusCode: 201,
      message: "Resource uploaded successfully",
      data: result,
    });
  }
);
