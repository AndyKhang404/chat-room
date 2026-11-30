export interface StoredFile {
  dataUrl: string;
  mimeType: string;
  name: string;
  size: number;
  createdAt: number;
}

/** @deprecated định dạng kho ảnh của stub giai đoạn đầu */
export interface LegacyStoredImage {
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  createdAt: number;
}
