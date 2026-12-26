import crypto from "node:crypto";
import path from "node:path";
import { Readable } from "node:stream";
import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/apiResponse.js";

const isR2Configured = (): boolean =>
  Boolean(
    env.R2_ACCOUNT_ID &&
      env.R2_ACCESS_KEY_ID &&
      env.R2_SECRET_ACCESS_KEY &&
      env.R2_BUCKET_NAME
  );

let r2Client: S3Client | null = null;
const getR2Client = (): S3Client => {
  if (!isR2Configured()) {
    throw new AppError(
      "ShikhaiBD cloud media storage is not configured on this server",
      503
    );
  }
  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      },
    });
  }
  return r2Client;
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
      cb(
        new AppError(
          "Only JPG, PNG, WebP, GIF, or SVG images are allowed",
          400
        )
      );
      return;
    }
    cb(null, true);
  },
});

export const uploadFirstPartyMedia = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const file = req.file;
    if (!file) {
      throw new AppError("Image file is required", 400);
    }

    const ext = EXT_BY_MIME[file.mimetype] || ".png";
    const stem = sanitizeStem(file.originalname || "asset");
    const suffix = crypto.randomBytes(4).toString("hex");
    const filename = `${stem}-${suffix}${ext}`;
    const objectKey = `cms-media/${filename}`;

    const client = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: objectKey,
        Body: file.buffer,
        ContentType: file.mimetype,
        CacheControl: "public, max-age=31536000, immutable",
      })
    );

    const url = env.R2_PUBLIC_URL
      ? `${env.R2_PUBLIC_URL}/${objectKey}`
      : `/media/${filename}`;

    return sendResponse(res, {
      statusCode: 201,
      message: "Image uploaded to ShikhaiBD cloud media storage",
      data: {
        filename,
        url,
        size: file.size,
        mimeType: file.mimetype,
      },
    });
  } catch (err) {
    return next(err);
  }
};

export const serveFirstPartyMedia = async (req: Request, res: Response) => {
  const rawName = String(req.params.filename || "");
  if (!/^[a-z0-9._-]+$/i.test(rawName) || rawName.includes("..")) {
    res.status(400).send("Invalid filename");
    return;
  }

  try {
    const client = getR2Client();
    const obj = await client.send(
      new GetObjectCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: `cms-media/${rawName}`,
      })
    );
    if (obj.Body) {
      if (obj.ContentType) {
        res.setHeader("Content-Type", obj.ContentType);
      }
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      if (obj.Body instanceof Readable) {
        obj.Body.pipe(res);
        return;
      }
      const bytes = await obj.Body.transformToByteArray();
      res.send(Buffer.from(bytes));
      return;
    }
  } catch {
    // Fall through to 404
  }

  res.status(404).send("Not found");
};
