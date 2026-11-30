import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { S3StorageDriver } from "../src/storage/s3.js";

describe("S3 config & storage driver", () => {
  it("validates required S3 env vars when STORAGE_DRIVER=s3", () => {
    expect(() =>
      loadConfig({
        MONGODB_URI: "mongodb://localhost:27017/roomly",
        STORAGE_DRIVER: "s3",
      })
    ).toThrow();

    const cfg = loadConfig({
      MONGODB_URI: "mongodb://localhost:27017/roomly",
      STORAGE_DRIVER: "s3",
      S3_ENDPOINT: "http://localhost:8333",
      S3_REGION: "us-east-1",
      S3_BUCKET: "roomly-uploads",
      S3_ACCESS_KEY_ID: "roomly",
      S3_SECRET_ACCESS_KEY: "roomlysecret",
    });

    expect(cfg.storageDriver).toBe("s3");
    expect(cfg.s3?.bucket).toBe("roomly-uploads");
    expect(cfg.s3?.endpoint).toBe("http://localhost:8333");
  });

  it("builds relative /files/ URL by default and CDN URL when S3_PUBLIC_BASE_URL is set", () => {
    const proxied = new S3StorageDriver({
      endpoint: "http://localhost:8333",
      region: "us-east-1",
      bucket: "roomly-uploads",
      accessKeyId: "roomly",
      secretAccessKey: "roomlysecret",
    });
    expect(proxied.publicUrl("/images/2026/11/abc.png")).toBe(
      "/files/images/2026/11/abc.png"
    );

    const cdn = new S3StorageDriver({
      endpoint: "https://account.r2.cloudflarestorage.com",
      region: "auto",
      bucket: "roomly-uploads",
      accessKeyId: "k",
      secretAccessKey: "s",
      publicBaseUrl: "https://cdn.example.com/",
    });
    expect(cdn.publicUrl("images/2026/11/abc.png")).toBe(
      "https://cdn.example.com/images/2026/11/abc.png"
    );
  });
});
