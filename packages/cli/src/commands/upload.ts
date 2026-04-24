import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, join, relative, resolve } from 'node:path';
import { DEMO_FILE_MAX_BYTES, DEMO_PUBLIC_KEY, upload as sdkUpload } from '@dropkit/sdk';
import { flagBool, flagString, type ParsedArgs } from '../util/args.js';
import { readConfig, resolveApiBase, resolveKey } from '../util/config.js';
import { ExitCode, type ExitCodeValue } from '../util/exit.js';
import { createLogger } from '../util/logger.js';

interface UploadItem {
  path: string;
  relativeName: string;
}

export async function upload(args: ParsedArgs): Promise<ExitCodeValue> {
  const json = flagBool(args.flags, 'json');
  const log = createLogger({ json });

  const path = args.positional[0];
  if (!path) {
    log.error('dropkit upload <path>: missing path argument.');
    return ExitCode.VALIDATION;
  }

  const absolute = resolve(process.cwd(), path);
  let info;
  try {
    info = await stat(absolute);
  } catch {
    log.error(`cannot read: ${path}`);
    return ExitCode.VALIDATION;
  }

  const config = await readConfig();
  const resolved = resolveKey(config);
  const endpoint = resolveApiBase(config);
  const explicitKey = flagString(args.flags, 'key');

  let key: string;
  let isDemo = false;
  if (explicitKey) {
    key = explicitKey;
  } else if (resolved.key) {
    key = resolved.key;
  } else {
    key = DEMO_PUBLIC_KEY;
    isDemo = true;
    if (!json) {
      log.warn(
        'No DROPKIT_KEY set. Uploading to the public demo (files expire in 1 hour, 10 MB cap).',
      );
      log.warn('Run `dropkit login` to use a permanent project.');
    }
  }

  const items = await collectItems(absolute, info.isDirectory() ? basename(absolute) : null);

  if (isDemo) {
    const tooBig = items.find((it) => it.size > DEMO_FILE_MAX_BYTES);
    if (tooBig) {
      log.error(
        `"${tooBig.relativeName}" is ${formatBytes(tooBig.size)}. Demo uploads cap at ${formatBytes(DEMO_FILE_MAX_BYTES)}. Run \`dropkit login\` for higher limits.`,
      );
      return ExitCode.VALIDATION;
    }
  }

  const results: Array<{ name: string; url: string; id: string }> = [];
  for (const item of items) {
    const bytes = await readFile(item.path);
    const blob = new Blob([new Uint8Array(bytes)]);
    const file = Object.assign(blob, { name: item.relativeName }) as File;
    const { data, error } = await sdkUpload(file, { key, endpoint });
    if (error) {
      log.error(`${item.relativeName}: ${error.code}: ${error.message}`);
      if (error.fix && !json) log.warn(`  fix: ${error.fix}`);
      return mapErrorToExit(error.code);
    }
    results.push({ name: data.name, url: data.url, id: data.id });
    if (!json) log.info(`${item.relativeName} -> ${data.url}`);
  }

  if (json) {
    log.result({ demo: isDemo, uploads: results });
  } else if (isDemo) {
    log.info('');
    log.info('These URLs expire in 1 hour. Run `dropkit login` to keep them permanent.');
  }
  return ExitCode.OK;
}

interface CollectedItem extends UploadItem {
  size: number;
}

async function collectItems(absolutePath: string, folderName: string | null): Promise<CollectedItem[]> {
  const info = await stat(absolutePath);
  if (info.isFile()) {
    return [{ path: absolutePath, relativeName: basename(absolutePath), size: info.size }];
  }
  if (!info.isDirectory()) return [];

  const out: CollectedItem[] = [];
  await walk(absolutePath, absolutePath, folderName ?? basename(absolutePath), out);
  return out;
}

async function walk(
  root: string,
  dir: string,
  prefix: string,
  out: CollectedItem[],
): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      await walk(root, full, prefix, out);
    } else if (entry.isFile()) {
      const rel = relative(root, full);
      const info = await stat(full);
      out.push({ path: full, relativeName: `${prefix}/${rel}`, size: info.size });
    }
  }
}

function mapErrorToExit(code: string): ExitCodeValue {
  if (code === 'missing_key' || code === 'invalid_key' || code === 'missing_auth') {
    return ExitCode.AUTH_REQUIRED;
  }
  if (code === 'upload_failed' || code.startsWith('http_')) return ExitCode.NETWORK;
  return ExitCode.VALIDATION;
}

function formatBytes(n: number): string {
  const MB = 1024 * 1024;
  if (n >= MB) return `${(n / MB).toFixed(1)} MB`;
  return `${(n / 1024).toFixed(0)} KB`;
}
