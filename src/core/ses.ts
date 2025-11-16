import 'ses';
import type { LockdownOptions } from 'ses';

let lockedDown = false;

const defaultOptions: LockdownOptions = Object.freeze({
  consoleTaming: 'unsafe',
  errorTaming: 'unsafe',
  stackFiltering: 'concise',
});

/**
 * Applies SES lockdown exactly once for the current process.
 * Additional calls are no-ops so multiple entry points can share the same helper.
 */
export function initializeSES(options?: LockdownOptions): void {
  if (lockedDown) {
    return;
  }

  if (typeof lockdown !== 'function') {
    throw new Error('SES is not available: lockdown() missing from global scope');
  }

  const mergedOptions = { ...defaultOptions, ...options };
  lockdown(mergedOptions);
  lockedDown = true;
  console.log('[ses] lockdown() applied with hardened intrinsics');
}
