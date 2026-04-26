import type {
  ApiError,
  ApiResult,
  CompleteUploadResponse,
  FileVisibility,
  ImageTransform,
  SignFileUrlResponse,
  SignUploadRequest,
  SignUploadResponse,
} from './types.js';

export interface UploadOptions {
  /** Your dropkit public or secret key. `pk_live_...` or `sk_live_...`. */
  key: string;
  /** API endpoint. Defaults to `https://api.dropkit.app`. */
  endpoint?: string;
  /** "public" (default) or "private". Private files require a signed URL to read. */
  visibility?: FileVisibility;
  /** Metadata to attach to the file. */
  metadata?: Record<string, string>;
  /** Progress callback. Fires as bytes are uploaded. */
  onProgress?: (bytes: number, total: number) => void;
  /** Abort signal. */
  signal?: AbortSignal;
}

export interface UploadedFile {
  id: string;
  url: string;
  name: string;
  size: number;
  type: string;
  visibility: FileVisibility;
}

export interface SignUrlOptions {
  key: string;
  endpoint?: string;
  /** Seconds until the signed URL expires. Default 3600 (1 hour), max 604800 (7 days). */
  expiresIn?: number;
  /** Image transform baked into the signed URL (image files only). The CDN
   *  applies these on read, so a single signed URL can be used directly as an
   *  `<img src>` for a thumbnail. */
  transform?: ImageTransform;
  signal?: AbortSignal;
}

export type UploadResult = ApiResult<UploadedFile>;

interface FileLike {
  name?: string;
  size: number;
  type: string;
  stream(): ReadableStream<Uint8Array>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

const DEFAULT_ENDPOINT = 'https://api.dropkit.app';

function err(code: string, message: string, fix?: string): { data: null; error: ApiError } {
  return { data: null, error: fix ? { code, message, fix } : { code, message } };
}

async function readApiError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as { error?: ApiError };
    if (body?.error) return body.error;
  } catch {}
  return { code: `http_${res.status}`, message: res.statusText || 'Request failed' };
}

/**
 * Upload a file. Returns { data, error }.
 *
 * @example
 * const { data, error } = await upload(file, { key: 'pk_live_...' });
 * if (error) throw new Error(error.message);
 * console.log(data.url);
 */
export async function upload(
  file: File | Blob | FileLike,
  options: UploadOptions,
): Promise<UploadResult> {
  if (!options?.key) {
    return err('missing_key', 'upload() called without a key.', 'Pass { key: "pk_live_..." }.');
  }

  const endpoint = (options.endpoint ?? DEFAULT_ENDPOINT).replace(/\/$/, '');
  const name = (file as File).name ?? 'file';
  const mime = file.type || 'application/octet-stream';
  const size = file.size;
  const visibility: FileVisibility = options.visibility ?? 'public';

  const signBody: SignUploadRequest = { name, size, mime, visibility, metadata: options.metadata };
  const signRes = await fetch(`${endpoint}/v1/uploads/sign`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${options.key}` },
    body: JSON.stringify(signBody),
    signal: options.signal,
  });
  if (!signRes.ok) return { data: null, error: await readApiError(signRes) };
  const signed = (await signRes.json()) as SignUploadResponse;

  const putRes = await putWithProgress(signed.uploadUrl, file, {
    headers: signed.uploadHeaders,
    signal: options.signal,
    onProgress: options.onProgress,
  });
  if (!putRes.ok) {
    return err('upload_failed', `PUT failed with ${putRes.status}.`, 'Check network and retry.');
  }

  const completeRes = await fetch(`${endpoint}/v1/uploads/${signed.fileId}/complete`, {
    method: 'POST',
    headers: { authorization: `Bearer ${options.key}` },
    signal: options.signal,
  });
  if (!completeRes.ok) return { data: null, error: await readApiError(completeRes) };
  const completed = (await completeRes.json()) as CompleteUploadResponse;

  return {
    data: {
      id: completed.file.id,
      url: completed.publicUrl,
      name: completed.file.name,
      size: completed.file.size,
      type: completed.file.mime,
      visibility,
    },
    error: null,
  };
}

/**
 * Mint a time-limited signed URL for a file. Use this to serve private files
 * to a browser. Works for public files too; they just don't need it.
 *
 * Pass `transform` to bake image-resize params into the URL. The CDN applies
 * them on read so the URL works as an `<img src>` for a thumbnail.
 *
 * @example
 * const { data, error } = await signFileUrl('abc123', { key: 'sk_live_...', expiresIn: 3600 });
 * if (data) window.location.href = data.url;
 *
 * @example
 * // 200x200 webp thumbnail in one call
 * const { data } = await signFileUrl('abc123', {
 *   key: 'sk_live_...',
 *   transform: { w: 200, h: 200, fit: 'cover', format: 'webp' },
 * });
 */
export async function signFileUrl(
  fileId: string,
  options: SignUrlOptions,
): Promise<ApiResult<SignFileUrlResponse>> {
  if (!options?.key) {
    return err('missing_key', 'signFileUrl() called without a key.');
  }
  const endpoint = (options.endpoint ?? DEFAULT_ENDPOINT).replace(/\/$/, '');
  const res = await fetch(`${endpoint}/v1/files/${fileId}/sign`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${options.key}` },
    body: JSON.stringify({ expiresIn: options.expiresIn, transform: options.transform }),
    signal: options.signal,
  });
  if (!res.ok) return { data: null, error: await readApiError(res) };
  const body = (await res.json()) as SignFileUrlResponse;
  return { data: body, error: null };
}

async function putWithProgress(
  url: string,
  body: File | Blob | FileLike,
  opts: {
    headers: Record<string, string>;
    signal?: AbortSignal;
    onProgress?: (bytes: number, total: number) => void;
  },
): Promise<{ ok: boolean; status: number }> {
  if (typeof XMLHttpRequest !== 'undefined' && opts.onProgress) {
    return await new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url);
      for (const [k, v] of Object.entries(opts.headers)) xhr.setRequestHeader(k, v);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) opts.onProgress?.(e.loaded, e.total);
      };
      xhr.onload = () => resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status });
      xhr.onerror = () => resolve({ ok: false, status: xhr.status || 0 });
      opts.signal?.addEventListener('abort', () => xhr.abort());
      xhr.send(body as Blob);
    });
  }
  const res = await fetch(url, {
    method: 'PUT',
    headers: opts.headers,
    body: body as BodyInit,
    signal: opts.signal,
  });
  return { ok: res.ok, status: res.status };
}

/**
 * Delete a file. Requires a secret key (`sk_live_...`) except on the shared
 * demo project. Returns `{ data: { deleted: true }, error: null }` on success.
 */
export interface DeleteOptions {
  key: string;
  endpoint?: string;
  signal?: AbortSignal;
}

export async function deleteFile(
  fileId: string,
  options: DeleteOptions,
): Promise<ApiResult<{ deleted: true }>> {
  if (!options?.key) {
    return err('missing_key', 'deleteFile() called without a key.');
  }
  const endpoint = (options.endpoint ?? DEFAULT_ENDPOINT).replace(/\/$/, '');
  const res = await fetch(`${endpoint}/v1/files/${fileId}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${options.key}` },
    signal: options.signal,
  });
  if (!res.ok) return { data: null, error: await readApiError(res) };
  return { data: { deleted: true }, error: null };
}

export interface DropkitClientOptions {
  /** Your dropkit key. `pk_live_...`, `sk_live_...`, or a bundled `pk_demo_...`. */
  key: string;
  /** API endpoint. Defaults to `https://api.dropkit.app`. */
  endpoint?: string;
}

export interface DropkitClient {
  upload(
    file: File | Blob | FileLike,
    options?: Omit<UploadOptions, 'key' | 'endpoint'>,
  ): Promise<UploadResult>;
  sign(
    fileId: string,
    options?: Omit<SignUrlOptions, 'key' | 'endpoint'>,
  ): Promise<ApiResult<SignFileUrlResponse>>;
  delete(fileId: string, options?: Omit<DeleteOptions, 'key' | 'endpoint'>): Promise<ApiResult<{ deleted: true }>>;
}

/**
 * Create a dropkit client bound to a key. Reuse the client across calls.
 *
 * @example
 * const client = dropkit({ key: process.env.DROPKIT_KEY });
 * const { data, error } = await client.upload(file);
 */
export function dropkit(options: DropkitClientOptions): DropkitClient {
  const { key, endpoint } = options;
  return {
    upload(file, opts) {
      return upload(file, { ...(opts ?? {}), key, endpoint });
    },
    sign(fileId, opts) {
      return signFileUrl(fileId, { ...(opts ?? {}), key, endpoint });
    },
    delete(fileId, opts) {
      return deleteFile(fileId, { ...(opts ?? {}), key, endpoint });
    },
  };
}

export type {
  ApiError,
  ApiResult,
  FileVisibility,
  ImageTransform,
  SignFileUrlResponse,
} from './types.js';

/**
 * Public key bundled with @dropkit/cli for zero-signup demo uploads.
 * Must match DEMO_PUBLIC_KEY on the server (apps/dash/src/lib/server/demo.ts
 * in the storage-service repo). Changing it invalidates every existing CLI
 * install.
 */
export const DEMO_PUBLIC_KEY = 'pk_demo_dropkit_try_0001' as const;
export const DEMO_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const DEMO_TOTAL_MAX_BYTES = 50 * 1024 * 1024 * 1024;
export const DEMO_FILE_TTL_MS = 60 * 60 * 1000;
