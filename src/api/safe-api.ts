import { randomUUID } from 'node:crypto';

const RUNTIME_VERSION = '0.2.0-phase2';

type SafeConsole = Pick<typeof console, 'log' | 'info' | 'warn' | 'error'>;

export interface TimerHandle {
  stop(): void;
  readonly intervalMs: number;
}

export interface TimerCapability {
  /**
   * Creates a promise that resolves after the given number of milliseconds.
   * Enforces the per-capsule timer quota before allocating the timer.
   */
  delay(ms: number): Promise<void>;
  /**
   * Schedules a recurring handler with the requested interval.
   * The implementation tracks the timer so it can contribute to quota calculations.
   */
  setInterval(handler: () => void | Promise<void>, intervalMs: number): TimerHandle;
}

export interface RandomCapability {
  /** Returns a floating-point number between 0 and 1 (inclusive of 0, exclusive of 1). */
  random(): number;
  /** Generates a random UUID using Node's `crypto.randomUUID`. */
  uuid(): string;
}

export interface MessagingCapability {
  /** Emits a payload on the provided topic after enforcing quota limits. */
  publish(topic: string, payload: unknown): void;
}

export interface SafeApi {
  readonly console: SafeConsole;
  readonly timers: TimerCapability;
  readonly randomness: RandomCapability;
  readonly messaging: MessagingCapability;
  readonly version: string;
  /** Shortcut to `randomness.random()`; maintained for backwards compatibility. */
  random(): number;
  /** Shortcut to `timers.delay()`; maintained for backwards compatibility. */
  delay(ms: number): Promise<void>;
}

export interface TimerQuota {
  /** Maximum concurrent timers (timeouts + intervals) allowed per capsule. */
  maxConcurrent: number;
  /** Longest single-shot delay a capsule can request. */
  maxDelayMs: number;
  /** Longest interval a capsule can request. */
  maxIntervalMs: number;
}

export interface MessagingQuota {
  /** Maximum publish calls allowed for the lifetime of a capsule instance. */
  maxEvents: number;
}

export interface CapabilityBudget {
  timers?: Partial<TimerQuota>;
  messaging?: Partial<MessagingQuota>;
}

export interface QuotaExceededInfo {
  capsuleName: string;
  capability: 'timers' | 'messaging';
  limit: number;
  attempted: number;
  message: string;
}

export interface CreateSafeApiOptions {
  capsuleName?: string;
  budget?: CapabilityBudget;
  /** Optional callback so the host can observe quota violations without throwing. */
  onQuotaExceeded?: (info: QuotaExceededInfo) => void;
}

const DEFAULT_TIMER_QUOTA: TimerQuota = {
  maxConcurrent: 5,
  maxDelayMs: 60_000,
  maxIntervalMs: 3_600_000,
};

const DEFAULT_MESSAGING_QUOTA: MessagingQuota = {
  maxEvents: 100,
};

/**
 * Builds the safe API surface that every capsule receives.
 * Exposes console, randomness, timers, and messaging capabilities with quota enforcement.
 */
export function createSafeApi(options: CreateSafeApiOptions = {}): SafeApi {
  const { capsuleName = 'capsule', budget, onQuotaExceeded } = options;
  const prefix = `[capsule:${capsuleName}]`;
  const notifyQuotaExceeded = onQuotaExceeded ?? (() => {});

  const safeConsole: SafeConsole = Object.freeze({
    log: (...args: unknown[]) => console.log(prefix, ...args),
    info: (...args: unknown[]) => console.info(prefix, ...args),
    warn: (...args: unknown[]) => console.warn(prefix, ...args),
    error: (...args: unknown[]) => console.error(prefix, ...args),
  });

  const timerQuota = { ...DEFAULT_TIMER_QUOTA, ...budget?.timers };
  const messagingQuota = { ...DEFAULT_MESSAGING_QUOTA, ...budget?.messaging };

  const timers = createTimerCapability({
    capsuleName,
    quota: timerQuota,
    notify: notifyQuotaExceeded,
    logger: safeConsole,
  });
  const randomness = createRandomCapability();
  const messaging = createMessagingCapability({
    capsuleName,
    quota: messagingQuota,
    logger: safeConsole,
    notify: notifyQuotaExceeded,
  });

  return {
    console: safeConsole,
    timers,
    randomness,
    messaging,
    version: RUNTIME_VERSION,
    random: () => randomness.random(),
    delay: (ms: number) => timers.delay(ms),
  };
}

/** Returns hardened randomness helpers for a capsule. */
function createRandomCapability(): RandomCapability {
  return Object.freeze({
    random: () => Math.random(),
    uuid: () => randomUUID(),
  });
}

/**
 * Creates timer helpers that enforce quotas and keep bookkeeping of active handles.
 * The caller is responsible for exposing this capability to the capsule.
 */
function createTimerCapability(params: {
  capsuleName: string;
  quota: TimerQuota;
  notify: (info: QuotaExceededInfo) => void;
  logger: SafeConsole;
}): TimerCapability {
  const { capsuleName, quota, notify, logger } = params;
  const activeTimeouts = new Set<NodeJS.Timeout>();
  const activeIntervals = new Set<NodeJS.Timeout>();

  function enforce(condition: boolean, limit: number, attempted: number, message: string): void {
    if (condition) {
      return;
    }

    notify({
      capsuleName,
      capability: 'timers',
      limit,
      attempted,
      message,
    });
    throw new Error(`[api:${capsuleName}] ${message}`);
  }

  function currentLoad(): number {
    return activeTimeouts.size + activeIntervals.size;
  }

  const capability: TimerCapability = {
    delay(ms: number): Promise<void> {
      enforce(ms <= quota.maxDelayMs, quota.maxDelayMs, ms, `delay exceeds maximum duration (${quota.maxDelayMs}ms)`);
      enforce(currentLoad() < quota.maxConcurrent, quota.maxConcurrent, currentLoad() + 1, 'timer budget exhausted');

      return new Promise<void>((resolve) => {
        const handle = setTimeout(() => {
          activeTimeouts.delete(handle);
          resolve();
        }, Math.max(ms, 0));
        activeTimeouts.add(handle);
      });
    },

    setInterval(handler: () => void | Promise<void>, intervalMs: number): TimerHandle {
      enforce(intervalMs <= quota.maxIntervalMs, quota.maxIntervalMs, intervalMs, `interval exceeds maximum duration (${quota.maxIntervalMs}ms)`);
      enforce(currentLoad() < quota.maxConcurrent, quota.maxConcurrent, currentLoad() + 1, 'timer budget exhausted');

      const wrappedHandler = () => {
        try {
          const result = handler();
          if (result instanceof Promise) {
            void result.catch((error) => logger.error(`[api:${capsuleName}] interval handler error`, error));
          }
        } catch (error) {
          logger.error(`[api:${capsuleName}] interval handler error`, error);
        }
      };

      const handle = setInterval(wrappedHandler, Math.max(intervalMs, 1));
      activeIntervals.add(handle);

      return {
        intervalMs,
        stop() {
          if (activeIntervals.has(handle)) {
            clearInterval(handle);
            activeIntervals.delete(handle);
          }
        },
      };
    },
  };

  return Object.freeze(capability);
}

/**
 * Creates a messaging facade that currently logs publishes and enforces quotas.
 * Future work can wire this into queues, sockets, or other host-provided transports.
 */
function createMessagingCapability(params: {
  capsuleName: string;
  quota: MessagingQuota;
  logger: SafeConsole;
  notify: (info: QuotaExceededInfo) => void;
}): MessagingCapability {
  const { capsuleName, quota, logger, notify } = params;
  let eventsPublished = 0;

  return Object.freeze({
    publish(topic: string, payload: unknown): void {
      if (eventsPublished >= quota.maxEvents) {
        notify({
          capsuleName,
          capability: 'messaging',
          limit: quota.maxEvents,
          attempted: eventsPublished + 1,
          message: `messaging event limit of ${quota.maxEvents} reached`,
        });
        throw new Error(`[api:${capsuleName}] messaging quota exceeded`);
      }

      eventsPublished += 1;
      logger.info(`[api:${capsuleName}] publish -> ${topic}`, {
        size: payload ? JSON.stringify(payload).length : 0,
      });
      // TODO: pipe payload into a host-provided channel.
    },
  });
}
