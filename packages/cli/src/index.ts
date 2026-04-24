#!/usr/bin/env node
import { parseArgs } from './util/args.js';
import { ExitCode } from './util/exit.js';
import { init } from './commands/init.js';
import { upload } from './commands/upload.js';
import { login } from './commands/login.js';
import { logout } from './commands/logout.js';
import { whoami } from './commands/whoami.js';

const HELP = `dropkit - file uploads in one command.

Usage:
  dropkit init [flags]            Wire dropkit into the current project.
  dropkit upload <path> [flags]   Upload a file or folder. Falls back to demo if no key.
  dropkit login [flags]           Save a project key for future use.
  dropkit logout                  Clear the saved key.
  dropkit whoami                  Show the current auth state.

Global flags:
  --json              Emit machine-readable output on stdout, diagnostics on stderr.
  --key <key>         Override the saved key and DROPKIT_KEY env var.
  --endpoint <url>    Override the API endpoint.
  -h, --help          Show this message.

Env:
  DROPKIT_KEY         Key to use. Env var beats saved config. CI-friendly.
  DROPKIT_ENDPOINT    API endpoint. Defaults to https://api.dropkit.app.

Docs:
  https://dropkit.app/docs
`;

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv[0] === '-h' || argv[0] === '--help') {
    process.stdout.write(HELP);
    return argv.length === 0 ? ExitCode.VALIDATION : ExitCode.OK;
  }

  const command = argv[0];
  const rest = parseArgs(argv.slice(1));

  switch (command) {
    case 'init':
      return await init(rest);
    case 'upload':
      return await upload(rest);
    case 'login':
      return await login(rest);
    case 'logout':
      return await logout(rest);
    case 'whoami':
      return await whoami(rest);
    default:
      process.stderr.write(`dropkit: unknown command "${command}"\n`);
      process.stderr.write(HELP);
      return ExitCode.VALIDATION;
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`dropkit: ${msg}\n`);
    process.exit(ExitCode.NETWORK);
  });
