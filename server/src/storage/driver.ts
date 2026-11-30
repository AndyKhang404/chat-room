/** Abstraction over binary object storage (local disk or S3-compatible object storage). */
export interface StorageDriver {
  put(key: string, buffer: Buffer, mimeType: string): Promise<void>;
  delete(key: string): Promise<void>;
  /** Returns a relative or absolute URL clients can use to fetch the file. */
  publicUrl(key: string): string;
  /** Optional local path resolution for serving files via Express sendFile. */
  resolvePath?(key: string): string;
  /** Optional byte reader for proxying remote storage objects through Express. */
  get?(key: string): Promise<Buffer | null>;
  /** Optional bucket initialization hook called at server startup. */
  ensureBucket?(): Promise<void>;
}
