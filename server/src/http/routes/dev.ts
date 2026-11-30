import { Router } from "express";
import { z } from "zod";
import type { FaultController } from "../../dev/faults.js";
import { AppError } from "../../errors.js";

const faultPatchSchema = z.object({
  failWrites: z.number().int().min(0).max(100).optional(),
  dropAcks: z.number().int().min(0).max(100).optional(),
  failUploads: z.number().int().min(0).max(100).optional(),
});

export function createDevRouter(faults: FaultController): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    res.json(faults.getState());
  });

  router.post("/", (req, res) => {
    const parsed = faultPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError("VALIDATION", "Tham số fault không hợp lệ");
    }
    res.json(faults.setState(parsed.data));
  });

  return router;
}
