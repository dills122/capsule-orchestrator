const RUNTIME_VERSION = '0.1.0-skeleton';

type SafeConsole = Pick<typeof console, 'log' | 'info' | 'warn' | 'error'>;

export interface SafeApi {
  readonly console: SafeConsole;
  random(): number;
  readonly version: string;
  delay(ms: number): Promise<void>;
}

export interface CreateSafeApiOptions {
  capsuleName?: string;
}

export function createSafeApi(options: CreateSafeApiOptions = {}): SafeApi {
  const { capsuleName = 'capsule' } = options;
  const prefix = `[capsule:${capsuleName}]`;

  const safeConsole: SafeConsole = Object.freeze({
    log: (...args: unknown[]) => console.log(prefix, ...args),
    info: (...args: unknown[]) => console.info(prefix, ...args),
    warn: (...args: unknown[]) => console.warn(prefix, ...args),
    error: (...args: unknown[]) => console.error(prefix, ...args),
  });

  return {
    console: safeConsole,
    random: () => Math.random(),
    version: RUNTIME_VERSION,
    delay: (ms: number) =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      }),
  };
}
