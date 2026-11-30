import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { AppError } from "../src/errors.js";
import {
  MAX_IMAGE_BYTES,
  validateAndNormalizeImage,
} from "../src/images/validate.js";

describe("validateAndNormalizeImage", () => {
  it("accepts a valid PNG and returns dimensions", async () => {
    const png = await sharp({
      create: {
        width: 24,
        height: 16,
        channels: 3,
        background: { r: 255, g: 0, b: 0 },
      },
    })
      .png()
      .toBuffer();

    const res = await validateAndNormalizeImage(png);
    expect(res.mimeType).toBe("image/png");
    expect(res.ext).toBe("png");
    expect(res.width).toBe(24);
    expect(res.height).toBe(16);
    expect(res.size).toBeGreaterThan(0);
  });

  it("strips EXIF metadata from JPEG", async () => {
    const jpegWithExif = await sharp({
      create: {
        width: 20,
        height: 20,
        channels: 3,
        background: { r: 10, g: 20, b: 30 },
      },
    })
      .withExif({ IFD0: { Copyright: "SecretGPS" } })
      .jpeg()
      .toBuffer();

    const beforeMeta = await sharp(jpegWithExif).metadata();
    expect(beforeMeta.exif).toBeDefined();

    const res = await validateAndNormalizeImage(jpegWithExif);
    const afterMeta = await sharp(res.buffer).metadata();
    expect(afterMeta.exif).toBeUndefined();
  });

  it("rejects HTML/SVG/text disguised as an image", async () => {
    const fakeHtml = Buffer.from("<html><script>alert(1)</script></html>");
    await expect(validateAndNormalizeImage(fakeHtml)).rejects.toMatchObject({
      code: "IMAGE_INVALID",
    });

    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    await expect(validateAndNormalizeImage(svg)).rejects.toMatchObject({
      code: "IMAGE_INVALID",
    });
  });

  it("rejects truncated/corrupt JPEG bytes", async () => {
    const valid = await sharp({
      create: { width: 30, height: 30, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .jpeg()
      .toBuffer();
    const truncated = valid.subarray(0, 40);

    await expect(validateAndNormalizeImage(truncated)).rejects.toBeInstanceOf(
      AppError
    );
  });

  it("rejects files larger than 5 MB", async () => {
    const tooBig = Buffer.alloc(MAX_IMAGE_BYTES + 1, 0);
    await expect(validateAndNormalizeImage(tooBig)).rejects.toMatchObject({
      code: "TOO_LARGE",
    });
  });
});
