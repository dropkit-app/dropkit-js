import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile, appendFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { flagBool, flagString, type ParsedArgs } from '../util/args.js';
import { readConfig, writeConfig } from '../util/config.js';
import { ExitCode, type ExitCodeValue } from '../util/exit.js';
import { detectFramework, detectPackageManager, type Framework } from '../util/framework.js';
import { createLogger } from '../util/logger.js';
import { ask } from '../util/prompt.js';
import { scaffoldFor } from '../scaffolds/index.js';

export async function init(args: ParsedArgs): Promise<ExitCodeValue> {
  const json = flagBool(args.flags, 'json');
  const yes = flagBool(args.flags, 'yes');
  const dryRun = flagBool(args.flags, 'dry-run');
  const force = flagBool(args.flags, 'force');
  const log = createLogger({ json });
  const cwd = process.cwd();

  const fwOverride = flagString(args.flags, 'framework') as Framework | undefined;
  const detected = fwOverride ?? (await detectFramework(cwd));
  if (!detected) {
    log.error('Could not find package.json in the current directory.');
    return ExitCode.VALIDATION;
  }

  const config = await readConfig();
  const explicitKey = flagString(args.flags, 'key') ?? process.env.DROPKIT_KEY;
  const savedKey = config.defaultProject?.key;

  let key = explicitKey ?? savedKey;
  if (!key) {
    if (yes || json) {
      log.error(
        'No DROPKIT_KEY available. Run `dropkit login` first, or pass --key=<pk_live_...>.',
      );
      return ExitCode.AUTH_REQUIRED;
    }
    log.info(`Open ${config.dashBase}/keys and create a project key.`);
    const answer = (await ask('paste key:')).trim();
    if (!answer) return ExitCode.USER_ABORTED;
    if (!answer.startsWith('pk_live_') && !answer.startsWith('sk_live_')) {
      log.error('Keys must start with pk_live_ or sk_live_.');
      return ExitCode.VALIDATION;
    }
    key = answer;
    await writeConfig({
      ...config,
      defaultProject: config.defaultProject ?? {
        id: 'default',
        name: flagString(args.flags, 'name') ?? '',
        slug: 'default',
        key,
      },
    });
  }

  const steps: string[] = [];
  const plan = {
    framework: detected,
    envFile: '.env.local',
    scaffold: scaffoldFor(detected),
  };

  if (dryRun) {
    log.result(plan);
    if (!json) {
      log.info(`framework: ${plan.framework}`);
      log.info(`would write: ${plan.envFile}`);
      if (plan.scaffold) log.info(`would scaffold: ${plan.scaffold.path}`);
    }
    return ExitCode.OK;
  }

  await writeEnv(cwd, key);
  steps.push(`wrote DROPKIT_KEY to .env.local`);

  const scaffold = scaffoldFor(detected);
  if (scaffold) {
    const target = join(cwd, scaffold.path);
    if (existsSync(target) && !force) {
      log.error(
        `scaffold target exists: ${scaffold.path}. Re-run with --force to overwrite, or remove the file first.`,
      );
      return ExitCode.CONFLICT;
    }
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, scaffold.content);
    steps.push(`scaffolded ${scaffold.path}`);
  } else if (detected === 'node') {
    steps.push('framework is plain Node; no route scaffolded (use the SDK directly)');
  }

  const pm = detectPackageManager(cwd);
  const installed = await tryInstallSdk(cwd, pm);
  if (installed) steps.push(`installed @dropkit/sdk via ${pm}`);

  const result = {
    ok: true,
    framework: detected,
    packageManager: pm,
    steps,
    scaffoldPath: scaffold?.path ?? null,
  };
  if (json) {
    log.result(result);
    return ExitCode.OK;
  }

  log.info('');
  log.info(`Set up dropkit for ${detected}.`);
  for (const step of steps) log.info(`  - ${step}`);
  log.info('');
  log.info('Next:');
  log.info(`  ${pm} run dev`);
  if (scaffold) log.info(`  POST a file to ${scaffold.path.replace(/^(app|src|server)\//, '')}`);
  return ExitCode.OK;
}

async function writeEnv(cwd: string, key: string): Promise<void> {
  const envPath = join(cwd, '.env.local');
  const line = `DROPKIT_KEY=${key}\n`;
  if (!existsSync(envPath)) {
    await writeFile(envPath, line);
  } else {
    const current = await readFile(envPath, 'utf-8');
    if (/^DROPKIT_KEY=/m.test(current)) {
      const next = current.replace(/^DROPKIT_KEY=.*$/m, line.trim());
      await writeFile(envPath, next);
    } else {
      const prefix = current.endsWith('\n') || current === '' ? '' : '\n';
      await appendFile(envPath, `${prefix}${line}`);
    }
  }
  const gitignore = join(cwd, '.gitignore');
  if (existsSync(gitignore)) {
    const current = await readFile(gitignore, 'utf-8');
    if (!/^\.env\.local$/m.test(current)) {
      await appendFile(gitignore, `${current.endsWith('\n') ? '' : '\n'}.env.local\n`);
    }
  }
}

async function tryInstallSdk(cwd: string, pm: 'bun' | 'pnpm' | 'yarn' | 'npm'): Promise<boolean> {
  const cmd =
    pm === 'bun'
      ? 'bun add @dropkit/sdk'
      : pm === 'pnpm'
        ? 'pnpm add @dropkit/sdk'
        : pm === 'yarn'
          ? 'yarn add @dropkit/sdk'
          : 'npm install @dropkit/sdk';
  try {
    execSync(cmd, { cwd, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
