/** Abstraction over binary object storage (local disk now, Cloudflare R2 later). */
export interface StorageDriver {
  put(key: string, buffer: Buffer, mimeType: string): Promise<void>;
  delete(key: string): Promise<void>;
  /** Returns a relative or absolute URL clients can use to fetch the file. */
  publicUrl(key: string): string;
  /** Optional local path resolution for serving files via Express. */
  resolvePath?(key: string): string;
}
