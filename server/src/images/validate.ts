import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import { AppError } from "../errors.js";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 8000;

const ALLOWED_MIMES: Record<string, "jpg" | "png" | "webp" | "gif"> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export interface ValidatedImage {
  buffer: Buffer;
  mimeType: string;
  ext: "jpg" | "png" | "webp" | "gif";
  width: number;
  height: number;
  size: number;
}

/**
 * Verifies image magic bytes, decodes with sharp to reject polyglots/corrupt files,
 * enforces dimension bounds, and re-encodes to strip EXIF/GPS metadata.
 */
export async function validateAndNormalizeImage(
  rawBuffer: Buffer
): Promise<ValidatedImage> {
  if (rawBuffer.length === 0) {
    throw new AppError("IMAGE_INVALID", "Tệp ảnh rỗng");
  }
  if (rawBuffer.length > MAX_IMAGE_BYTES) {
    throw new AppError("TOO_LARGE", "Ảnh vượt quá giới hạn 5 MB");
  }

  const detected = await fileTypeFromBuffer(rawBuffer);
  if (!detected || !ALLOWED_MIMES[detected.mime]) {
    throw new AppError(
      "IMAGE_INVALID",
      "Chỉ hỗ trợ ảnh JPEG, PNG, WebP hoặc GIF hợp lệ"
    );
  }

  const ext = ALLOWED_MIMES[detected.mime]!;

  try {
    const probe = sharp(rawBuffer, {
      animated: true,
      limitInputPixels: MAX_IMAGE_DIMENSION * MAX_IMAGE_DIMENSION,
    });
    const meta = await probe.metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;

    if (
      width <= 0 ||
      height <= 0 ||
      width > MAX_IMAGE_DIMENSION ||
      height > MAX_IMAGE_DIMENSION
    ) {
      throw new AppError(
        "IMAGE_INVALID",
        `Kích thước ảnh phải trong khoảng 1–${MAX_IMAGE_DIMENSION}px`
      );
    }

    const isAnimated = (meta.pages ?? 1) > 1;
    let pipeline = sharp(rawBuffer, {
      animated: isAnimated,
      limitInputPixels: MAX_IMAGE_DIMENSION * MAX_IMAGE_DIMENSION,
    });

    if (!isAnimated) {
      // Auto-orient static images using EXIF Orientation before stripping metadata
      pipeline = pipeline.rotate();
    }

    let outputBuffer: Buffer;
    switch (ext) {
      case "jpg":
        outputBuffer = await pipeline.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
        break;
      case "png":
        outputBuffer = await pipeline.png({ compressionLevel: 8 }).toBuffer();
        break;
      case "webp":
        outputBuffer = await pipeline.webp({ quality: 88 }).toBuffer();
        break;
      case "gif":
        outputBuffer = await pipeline.gif().toBuffer();
        break;
    }

    // Re-read normalized dimensions (rotate() may swap width/height)
    const outMeta = await sharp(outputBuffer, { animated: isAnimated }).metadata();
    return {
      buffer: outputBuffer,
      mimeType: detected.mime,
      ext,
      width: outMeta.width ?? width,
      height: outMeta.height ?? height,
      size: outputBuffer.length,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      "IMAGE_INVALID",
      "Không thể giải mã tệp ảnh (tệp hỏng hoặc không hợp lệ)"
    );
  }
}
