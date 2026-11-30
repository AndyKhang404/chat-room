import fs from "node:fs/promises";
import path from "node:path";
import type { StorageDriver } from "./driver.js";

/** Stores uploaded bytes on the local filesystem under baseDir. */
export class LocalStorageDriver implements StorageDriver {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  /** Ensures key stays within baseDir to prevent path traversal. */
  resolvePath(key: string): string {
    const normalized = path.posix.normalize(key).replace(/^(\.\.(\/|\\|$))+/, "");
    const target = path.resolve(this.baseDir, normalized);
    if (!target.startsWith(this.baseDir + path.sep) && target !== this.baseDir) {
      throw new Error("Invalid storage key");
    }
    return target;
  }

  async put(key: string, buffer: Buffer, _mimeType: string): Promise<void> {
    const target = this.resolvePath(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
  }

  async delete(key: string): Promise<void> {
    const target = this.resolvePath(key);
    try {
      await fs.unlink(target);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw err;
      }
    }
  }

  publicUrl(key: string): string {
    return `/files/${key.replace(/^\/+/, "")}`;
  }
}
