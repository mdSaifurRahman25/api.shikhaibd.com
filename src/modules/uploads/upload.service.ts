import crypto from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";

let cloudinaryConfigured = false;

const ensureCloudinaryConfigured = () => {
  if (
    !env.CLOUDINARY_CLOUD_NAME ||
    !env.CLOUDINARY_API_KEY ||
    !env.CLOUDINARY_API_SECRET
  ) {
    throw new AppError(
      "Image upload service is temporarily unavailable. Please contact ShikhaiBD Support.",
      503
    );
  }

  if (!cloudinaryConfigured) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
    cloudinaryConfigured = true;
  }
};

export interface UploadedImageResult {
  url: string;
  publicId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
}

/**
 * Uploads any image buffer to Cloudinary and automatically converts & compresses
 * it to WebP (`format: "webp"`, `quality: "auto:good"`) for blazing-fast Core Web Vitals.
 */
export const uploadImageToCloudinary = async (
  buffer: Buffer,
  folder: "thumbnails" | "avatars" | "academies" | "general" = "general"
): Promise<UploadedImageResult> => {
  ensureCloudinaryConfigured();

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: `shikhaibd/${folder}`,
        resource_type: "image",
        format: "webp",
        transformation: [
          { quality: "auto:good" },
          { fetch_format: "webp" },
          ...(folder === "avatars"
            ? [{ width: 400, height: 400, crop: "fill", gravity: "face" }]
            : folder === "thumbnails"
              ? [{ width: 1280, height: 720, crop: "limit" }]
              : [{ width: 1600, crop: "limit" }]),
        ],
      },
      (error, result) => {
        if (error || !result) {
          reject(
            new AppError(
              error?.message || "Image upload failed. Please try again.",
              502
            )
          );
          return;
        }

        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format,
          bytes: result.bytes,
        });
      }
    );

    uploadStream.end(buffer);
  });
};

export interface UploadedDocumentResult {
  url: string;
  publicId: string;
  bytes: number;
  originalName: string;
}

/**
 * Uploads a course resource document (PDF, DOCX, PPTX) to cloud storage
 * under `shikhaibd/documents`.
 */
export const uploadDocumentFile = async (
  buffer: Buffer,
  originalName: string
): Promise<UploadedDocumentResult> => {
  ensureCloudinaryConfigured();

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: "shikhaibd/documents",
        resource_type: "auto",
        use_filename: true,
        unique_filename: true,
      },
      (error, result) => {
        if (error || !result) {
          reject(
            new AppError(
              error?.message || "Document upload failed. Please try again.",
              502
            )
          );
          return;
        }

        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          bytes: result.bytes,
          originalName,
        });
      }
    );

    uploadStream.end(buffer);
  });
};

export interface BunnyVideoInitResult {
  videoId: string;
  libraryId: string;
  embedUrl: string;
  tusUploadEndpoint: string;
  expirationTime: number;
  authorizationSignature: string;
}

/**
 * Creates a Bunny Stream video placeholder and returns a signed TUS direct-upload
 * signature + anti-piracy iframe embed URL (`iframe.mediadelivery.net/embed/...`).
 */
export const initBunnyStreamUpload = async (
  title: string
): Promise<BunnyVideoInitResult> => {
  if (!env.BUNNY_STREAM_LIBRARY_ID || !env.BUNNY_STREAM_API_KEY) {
    throw new AppError(
      "Direct video upload is not activated on your workspace yet. Please contact ShikhaiBD Support or use YouTube/Vimeo embed.",
      503
    );
  }

  const libraryId = env.BUNNY_STREAM_LIBRARY_ID.trim();
  const apiKey = env.BUNNY_STREAM_API_KEY.trim();

  const createRes = await fetch(
    `https://video.bunnycdn.com/library/${libraryId}/videos`,
    {
      method: "POST",
      headers: {
        AccessKey: apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ title: title.trim() || "ShikhaiBD Lesson Video" }),
    }
  );

  if (!createRes.ok) {
    throw new AppError(
      "Could not initialize video upload. Please try again shortly.",
      502
    );
  }

  const data = (await createRes.json()) as { guid?: string };
  if (!data.guid) {
    throw new AppError("Video service did not return a valid video ID.", 502);
  }

  const expirationTime = Math.floor(Date.now() / 1000) + 3600; // 1 hour
  const authorizationSignature = crypto
    .createHash("sha256")
    .update(`${libraryId}${apiKey}${expirationTime}${data.guid}`)
    .digest("hex");

  return {
    videoId: data.guid,
    libraryId,
    embedUrl: `https://iframe.mediadelivery.net/embed/${libraryId}/${data.guid}`,
    tusUploadEndpoint: "https://video.bunnycdn.com/tusupload",
    expirationTime,
    authorizationSignature,
  };
};

export const uploadVideoFile = async (
  buffer: Buffer,
  title: string
): Promise<{ videoId: string; embedUrl: string }> => {
  const slot = await initBunnyStreamUpload(title);
  const apiKey = env.BUNNY_STREAM_API_KEY.trim();

  const uploadRes = await fetch(
    `https://video.bunnycdn.com/library/${slot.libraryId}/videos/${slot.videoId}`,
    {
      method: "PUT",
      headers: {
        AccessKey: apiKey,
        "Content-Type": "application/octet-stream",
      },
      body: new Uint8Array(buffer),
    }
  );

  if (!uploadRes.ok) {
    throw new AppError(
      "Video upload failed while transferring file. Please try again.",
      502
    );
  }

  return {
    videoId: slot.videoId,
    embedUrl: slot.embedUrl,
  };
};
