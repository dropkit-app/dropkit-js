// Public wire types. Kept in sync by convention with
// apps/dash/src/lib/server/api-types.ts in the storage-service repo. A change
// here is a wire-format change and must match the server.

export type FileVisibility = 'public' | 'private';

export interface ApiError {
  code: string;
  message: string;
  fix?: string;
}

export type ApiResult<T> =
  | { data: T; error: null }
  | { data: null; error: ApiError };

export interface FileRecord {
  id: string;
  projectId: string;
  name: string;
  mime: string;
  size: number;
  createdAt: number;
  visibility?: FileVisibility;
  metadata?: Record<string, string>;
}

export interface SignUploadRequest {
  name: string;
  size: number;
  mime: string;
  visibility?: FileVisibility;
  metadata?: Record<string, string>;
}

export interface SignUploadResponse {
  fileId: string;
  uploadUrl: string;
  uploadHeaders: Record<string, string>;
  publicUrl: string;
  expiresAt: number;
}

export interface CompleteUploadResponse {
  file: FileRecord;
  publicUrl: string;
}

export interface SignFileUrlResponse {
  url: string;
  expiresAt: number;
}
