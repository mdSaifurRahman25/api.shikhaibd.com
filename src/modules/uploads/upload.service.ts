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
      "Cloudinary is not configured yet. Please add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to your server environment.",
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
              error?.message || "Image upload to Cloudinary failed",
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
      "Bunny Stream is not configured yet. Add BUNNY_STREAM_LIBRARY_ID and BUNNY_STREAM_API_KEY in your server environment to enable direct Bunny video uploads.",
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
    const errText = await createRes.text();
    throw new AppError(
      `Bunny Stream video creation failed (${createRes.status}): ${errText.slice(0, 120)}`,
      502
    );
  }

  const data = (await createRes.json()) as { guid?: string };
  if (!data.guid) {
    throw new AppError("Bunny Stream did not return a video GUID", 502);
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
