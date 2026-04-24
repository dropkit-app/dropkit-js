import { flagBool, flagString, type ParsedArgs } from '../util/args.js';
import { readConfig, writeConfig } from '../util/config.js';
import { ExitCode, type ExitCodeValue } from '../util/exit.js';
import { createLogger } from '../util/logger.js';
import { ask } from '../util/prompt.js';

export async function login(args: ParsedArgs): Promise<ExitCodeValue> {
  const json = flagBool(args.flags, 'json');
  const log = createLogger({ json });
  const config = await readConfig();

  const providedKey = flagString(args.flags, 'key') ?? process.env.DROPKIT_KEY;

  let key: string;
  let name = '';
  let slug = '';
  let projectId = '';

  if (providedKey) {
    key = providedKey;
  } else if (json) {
    log.error('Interactive login requires a TTY. Pass --key=<pk_live_...> for non-interactive flows.');
    return ExitCode.VALIDATION;
  } else {
    log.info(`Opening ${config.dashBase}/keys to grab a project key.`);
    log.info('Paste the full key (pk_live_... or sk_live_...) below.');
    const answer = await ask('key:');
    if (!answer) {
      log.error('No key provided. Aborting.');
      return ExitCode.USER_ABORTED;
    }
    key = answer.trim();
  }

  if (!key.startsWith('pk_live_') && !key.startsWith('sk_live_')) {
    log.error('Keys must start with pk_live_ or sk_live_.');
    return ExitCode.VALIDATION;
  }

  if (!json) {
    const maybeName = await ask('project name (optional, only used to label this key locally):', '');
    name = maybeName;
    slug = slugify(maybeName) || 'project';
    projectId = slug;
  } else {
    name = 'default';
    slug = 'default';
    projectId = 'default';
  }

  const updated = {
    ...config,
    defaultProject: { id: projectId, name, slug, key },
  };
  await writeConfig(updated);

  log.result({ ok: true, project: { id: projectId, name, slug } });
  if (!json) {
    log.info('Saved. `dropkit upload <file>` will now use this key by default.');
  }
  return ExitCode.OK;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}
