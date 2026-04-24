import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export interface CliConfig {
  apiBase: string;
  dashBase: string;
  token?: string;
  userId?: string;
  email?: string;
  defaultProject?: { id: string; name: string; slug: string; key: string };
}

const DEFAULT_CONFIG: CliConfig = {
  apiBase: 'https://api.dropkit.app',
  dashBase: 'https://dash.dropkit.app',
};

export function configPath(): string {
  const home = homedir();
  return join(home, '.config', 'dropkit', 'auth.json');
}

export async function readConfig(): Promise<CliConfig> {
  try {
    const raw = await readFile(configPath(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<CliConfig>;
    return { ...DEFAULT_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export async function writeConfig(config: CliConfig): Promise<void> {
  const path = configPath();
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
}

export async function clearConfig(): Promise<void> {
  await rm(configPath(), { force: true });
}

/** Env var takes precedence over saved token. CI flows should set DROPKIT_KEY. */
export function resolveKey(config: CliConfig): { key: string | null; source: 'env' | 'config' | null } {
  const envKey = process.env.DROPKIT_KEY;
  if (envKey) return { key: envKey, source: 'env' };
  if (config.defaultProject?.key) return { key: config.defaultProject.key, source: 'config' };
  return { key: null, source: null };
}

export function resolveApiBase(config: CliConfig): string {
  return process.env.DROPKIT_ENDPOINT ?? config.apiBase;
}
