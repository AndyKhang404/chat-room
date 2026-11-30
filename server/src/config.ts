import { z } from "zod";
import path from "node:path";

const envSchema = z.object({
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  MONGODB_DB: z.string().min(1).default("roomly"),
  PORT: z.coerce.number().int().positive().default(3000),
  STORAGE_DRIVER: z.enum(["local"]).default("local"),
  UPLOAD_DIR: z.string().min(1).default("./uploads"),
  IMAGE_TTL_HOURS: z.coerce.number().positive().default(24),
  DEV_FAULTS: z
    .enum(["0", "1", "true", "false"])
    .default("0")
    .transform((v) => v === "1" || v === "true"),
});

export interface AppConfig {
  mongoUri: string;
  mongoDb: string;
  port: number;
  storageDriver: "local";
  uploadDir: string;
  imageTtlHours: number;
  devFaults: boolean;
}

/** Parses and validates process.env into a typed AppConfig. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  return {
    mongoUri: parsed.MONGODB_URI,
    mongoDb: parsed.MONGODB_DB,
    port: parsed.PORT,
    storageDriver: parsed.STORAGE_DRIVER,
    uploadDir: path.resolve(parsed.UPLOAD_DIR),
    imageTtlHours: parsed.IMAGE_TTL_HOURS,
    devFaults: parsed.DEV_FAULTS,
  };
}
