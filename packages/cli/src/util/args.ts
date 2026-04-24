export interface ParsedArgs {
  positional: string[];
  flags: Map<string, string | true>;
}

/**
 * Minimal arg parser. Supports:
 *   --flag              → flags.set('flag', true)
 *   --flag value        → flags.set('flag', 'value')
 *   --flag=value        → flags.set('flag', 'value')
 *   -f                  → flags.set('f', true)
 *   positional args go to `positional` in order.
 *
 * Does not validate flag names. Commands should look up what they need and
 * ignore the rest. Unknown flags do not error here.
 */
export function parseArgs(argv: string[]): ParsedArgs {
  const positional: string[] = [];
  const flags = new Map<string, string | true>();

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) continue;

    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq > -1) {
        flags.set(arg.slice(2, eq), arg.slice(eq + 1));
      } else {
        const name = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('-')) {
          flags.set(name, next);
          i++;
        } else {
          flags.set(name, true);
        }
      }
    } else if (arg.startsWith('-') && arg.length > 1) {
      flags.set(arg.slice(1), true);
    } else {
      positional.push(arg);
    }
  }

  return { positional, flags };
}

export function flagString(flags: Map<string, string | true>, name: string): string | undefined {
  const v = flags.get(name);
  return typeof v === 'string' ? v : undefined;
}

export function flagBool(flags: Map<string, string | true>, name: string): boolean {
  return flags.has(name);
}
