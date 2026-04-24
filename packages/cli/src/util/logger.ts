export interface Logger {
  info(msg: string): void;
  warn(msg: string): void;
  error(msg: string): void;
  result(value: unknown): void;
}

interface LoggerOptions {
  json: boolean;
}

export function createLogger(opts: LoggerOptions): Logger {
  if (opts.json) {
    return {
      info() {},
      warn() {},
      error(msg) {
        process.stderr.write(`${JSON.stringify({ level: 'error', message: msg })}\n`);
      },
      result(value) {
        process.stdout.write(`${JSON.stringify(value)}\n`);
      },
    };
  }
  return {
    info(msg) {
      process.stdout.write(`${msg}\n`);
    },
    warn(msg) {
      process.stderr.write(`! ${msg}\n`);
    },
    error(msg) {
      process.stderr.write(`dropkit: ${msg}\n`);
    },
    result(value) {
      if (typeof value === 'string') {
        process.stdout.write(`${value}\n`);
      } else {
        process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
      }
    },
  };
}
