import { Router } from "express";
import multer from "multer";
import type { DbContext } from "../../db/mongo.js";
import type { FaultController } from "../../dev/faults.js";
import { AppError } from "../../errors.js";
import { uploadImage } from "../../images/service.js";
import { MAX_IMAGE_BYTES } from "../../images/validate.js";
import type { StorageDriver } from "../../storage/driver.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
});

export function createImagesRouter(
  db: DbContext,
  storage: StorageDriver,
  faults?: FaultController
): Router {
  const router = Router();

  router.post("/", (req, res, next) => {
    upload.single("file")(req, res, async (err) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
          next(new AppError("TOO_LARGE", "Ảnh vượt quá giới hạn 5 MB"));
          return;
        }
        next(new AppError("VALIDATION", "Yêu cầu upload không hợp lệ"));
        return;
      }

      try {
        if (!req.file) {
          throw new AppError("VALIDATION", "Thiếu tệp ảnh tải lên");
        }
        const result = await uploadImage(
          { buffer: req.file.buffer, originalname: req.file.originalname },
          db,
          storage,
          faults
        );
        res.status(201).json(result);
      } catch (e) {
        next(e);
      }
    });
  });

  return router;
}
