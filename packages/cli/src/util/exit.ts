export const ExitCode = {
  OK: 0,
  AUTH_REQUIRED: 10,
  NETWORK: 20,
  VALIDATION: 30,
  USER_ABORTED: 40,
  CONFLICT: 50,
} as const;

export type ExitCodeValue = (typeof ExitCode)[keyof typeof ExitCode];
