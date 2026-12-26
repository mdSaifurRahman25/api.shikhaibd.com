import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import multer from "multer";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/apiResponse.js";

const MEDIA_DIR = path.resolve(process.cwd(), "storage", "cms-media");

const ensureMediaDir = () => {
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
};

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
]);

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
};

const sanitizeStem = (name: string): string => {
  const base = path.parse(name).name.toLowerCase();
  const clean = base.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return (clean || "image").slice(0, 60);
};

export const cmsMediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new AppError("Only JPG, PNG, WebP, GIF, or SVG images are allowed", 400));
      return;
    }
    cb(null, true);
  },
});

export const uploadFirstPartyMedia = (req: Request, res: Response) => {
  const file = req.file;
  if (!file) {
    throw new AppError("Image file is required", 400);
  }

  ensureMediaDir();
  const ext = EXT_BY_MIME[file.mimetype] || ".png";
  const stem = sanitizeStem(file.originalname || "asset");
  const suffix = crypto.randomBytes(4).toString("hex");
  const filename = `${stem}-${suffix}${ext}`;
  const targetPath = path.join(MEDIA_DIR, filename);

  fs.writeFileSync(targetPath, file.buffer);

  sendResponse(res, {
    statusCode: 201,
    message: "Image uploaded to first-party storage",
    data: {
      filename,
      /** First-party relative URL served directly on the tenant's own domain (/media/...) */
      url: `/media/${filename}`,
      size: file.size,
      mimeType: file.mimetype,
    },
  });
};

export const serveFirstPartyMedia = (req: Request, res: Response) => {
  const rawName = String(req.params.filename || "");
  if (!/^[a-z0-9._-]+$/i.test(rawName) || rawName.includes("..")) {
    res.status(400).send("Invalid filename");
    return;
  }

  const filePath = path.join(MEDIA_DIR, rawName);
  if (!fs.existsSync(filePath)) {
    res.status(404).send("Not found");
    return;
  }

  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.sendFile(filePath);
};
