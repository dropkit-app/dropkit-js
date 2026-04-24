import { flagBool, type ParsedArgs } from '../util/args.js';
import { clearConfig } from '../util/config.js';
import { ExitCode, type ExitCodeValue } from '../util/exit.js';
import { createLogger } from '../util/logger.js';

export async function logout(args: ParsedArgs): Promise<ExitCodeValue> {
  const json = flagBool(args.flags, 'json');
  const log = createLogger({ json });
  await clearConfig();
  log.result({ ok: true });
  if (!json) log.info('Signed out. Local config cleared.');
  return ExitCode.OK;
}
