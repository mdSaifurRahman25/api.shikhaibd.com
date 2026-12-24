import { Router } from "express";
import multer from "multer";
import { verifyRole, verifyToken } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../utils/AppError.js";
import * as uploadController from "./upload.controller.js";

const ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      cb(
        new AppError(
          "Only JPG, PNG, WebP, GIF, or AVIF image files are allowed",
          400
        )
      );
      return;
    }
    cb(null, true);
  },
});

const ALLOWED_VIDEO_MIME = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-matroska",
]);

const videoUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 500 * 1024 * 1024, // 500 MB max
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_VIDEO_MIME.has(file.mimetype)) {
      cb(new AppError("Only MP4, WebM, MOV, or MKV video files are allowed", 400));
      return;
    }
    cb(null, true);
  },
});

const ALLOWED_DOC_MIME = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB max
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_DOC_MIME.has(file.mimetype)) {
      cb(new AppError("Only PDF, Word, or PowerPoint files are allowed", 400));
      return;
    }
    cb(null, true);
  },
});

const router = Router();

router.post(
  "/image",
  verifyToken,
  imageUpload.single("file"),
  uploadController.handleUploadImage
);

router.post(
  "/document",
  verifyToken,
  verifyRole("instructor", "admin"),
  documentUpload.single("file"),
  uploadController.handleUploadDocument
);

router.post(
  "/video",
  verifyToken,
  verifyRole("instructor", "admin"),
  videoUpload.single("file"),
  uploadController.handleUploadVideo
);

router.post(
  "/bunny/init",
  verifyToken,
  verifyRole("instructor", "admin"),
  uploadController.handleInitBunnyVideo
);

export default router;
