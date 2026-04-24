import { DEMO_PUBLIC_KEY } from '@dropkit/sdk';
import { flagBool, type ParsedArgs } from '../util/args.js';
import { readConfig, resolveKey } from '../util/config.js';
import { ExitCode, type ExitCodeValue } from '../util/exit.js';
import { createLogger } from '../util/logger.js';

export async function whoami(args: ParsedArgs): Promise<ExitCodeValue> {
  const json = flagBool(args.flags, 'json');
  const log = createLogger({ json });
  const config = await readConfig();
  const resolved = resolveKey(config);

  const payload = {
    loggedIn: Boolean(resolved.key && resolved.key !== DEMO_PUBLIC_KEY),
    keySource: resolved.source,
    project: config.defaultProject
      ? {
          id: config.defaultProject.id,
          name: config.defaultProject.name,
          slug: config.defaultProject.slug,
          keyPrefix: config.defaultProject.key.slice(0, 11),
        }
      : null,
    apiBase: config.apiBase,
  };

  if (json) {
    log.result(payload);
    return ExitCode.OK;
  }

  if (!payload.loggedIn) {
    log.info('Not logged in. `dropkit upload <file>` will use the public demo.');
    log.info('Run `dropkit login` to attach a permanent key.');
    return ExitCode.OK;
  }

  log.info(`Source:  ${resolved.source}`);
  if (payload.project) {
    log.info(`Project: ${payload.project.name || payload.project.slug} (${payload.project.slug})`);
    log.info(`Key:     ${payload.project.keyPrefix}...`);
  }
  log.info(`API:     ${config.apiBase}`);
  return ExitCode.OK;
}
