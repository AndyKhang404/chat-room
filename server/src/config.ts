import { z } from "zod";
import path from "node:path";

const envSchema = z
  .object({
    MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
    MONGODB_DB: z.string().min(1).default("roomly"),
    PORT: z.coerce.number().int().positive().default(3000),
    STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
    UPLOAD_DIR: z.string().min(1).default("./uploads"),
    S3_ENDPOINT: z.string().trim().optional(),
    S3_REGION: z.string().trim().min(1).default("us-east-1"),
    S3_BUCKET: z.string().trim().optional(),
    S3_ACCESS_KEY_ID: z.string().trim().optional(),
    S3_SECRET_ACCESS_KEY: z.string().trim().optional(),
    S3_PUBLIC_BASE_URL: z.string().trim().optional(),
    IMAGE_TTL_HOURS: z.coerce.number().positive().default(24),
    DEV_FAULTS: z
      .enum(["0", "1", "true", "false"])
      .default("0")
      .transform((v) => v === "1" || v === "true"),
  })
  .superRefine((data, ctx) => {
    if (data.STORAGE_DRIVER === "s3") {
      if (!data.S3_BUCKET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["S3_BUCKET"],
          message: "S3_BUCKET is required when STORAGE_DRIVER=s3",
        });
      }
      if (!data.S3_ACCESS_KEY_ID) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["S3_ACCESS_KEY_ID"],
          message: "S3_ACCESS_KEY_ID is required when STORAGE_DRIVER=s3",
        });
      }
      if (!data.S3_SECRET_ACCESS_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["S3_SECRET_ACCESS_KEY"],
          message: "S3_SECRET_ACCESS_KEY is required when STORAGE_DRIVER=s3",
        });
      }
    }
  });

export interface S3Config {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
}

export interface AppConfig {
  mongoUri: string;
  mongoDb: string;
  port: number;
  storageDriver: "local" | "s3";
  uploadDir: string;
  s3?: S3Config;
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
    ...(parsed.STORAGE_DRIVER === "s3"
      ? {
          s3: {
            endpoint: parsed.S3_ENDPOINT || undefined,
            region: parsed.S3_REGION,
            bucket: parsed.S3_BUCKET!,
            accessKeyId: parsed.S3_ACCESS_KEY_ID!,
            secretAccessKey: parsed.S3_SECRET_ACCESS_KEY!,
            publicBaseUrl: parsed.S3_PUBLIC_BASE_URL || undefined,
          },
        }
      : {}),
    imageTtlHours: parsed.IMAGE_TTL_HOURS,
    devFaults: parsed.DEV_FAULTS,
  };
}
