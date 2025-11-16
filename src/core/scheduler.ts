import type { CapsuleTask } from './registry.js';
import { runTask } from './job-runner.js';

export interface SchedulerControl {
  scheduledTasks: string[];
  stop(): void;
}

const DEFAULT_INTERVAL_MS = 60_000;

export interface ScheduleResolution {
  intervalMs: number | null;
  reason?: string;
}

/**
 * Starts interval timers for every task with a supported schedule string.
 * Each trigger is executed via the job runner with metadata describing the interval.
 */
export function startScheduler(tasks: CapsuleTask[]): SchedulerControl {
  const handles: NodeJS.Timeout[] = [];
  const scheduledTasks: string[] = [];

  for (const task of tasks) {
    const resolution = resolveSchedule(task.schedule);
    if (!resolution.intervalMs) {
      if (task.schedule) {
        console.warn(`[scheduler] ${task.name} skipped: ${resolution.reason ?? 'invalid schedule'}`);
      }
      continue;
    }

    scheduledTasks.push(task.name);
    const handle = setInterval(() => {
      void runTask(task, {
        metadata: {
          trigger: 'interval',
          schedule: task.schedule,
          intervalMs: resolution.intervalMs,
        },
      });
    }, resolution.intervalMs);
    handles.push(handle);
  }

  console.log(`[scheduler] initialized with ${scheduledTasks.length} task(s)`);
  if (scheduledTasks.length === 0) {
    console.log('[scheduler] no interval-based tasks detected, scheduler idle');
  }

  return {
    scheduledTasks,
    stop() {
      for (const handle of handles) {
        clearInterval(handle);
      }
      console.log('[scheduler] stopped');
    },
  };
}

/**
 * Parses the supported schedule syntax and returns the resolved interval plus an optional error reason.
 * The scheduler and validator both rely on this helper.
 */
export function resolveSchedule(schedule?: string): ScheduleResolution {
  if (!schedule) {
    return { intervalMs: null, reason: 'no schedule provided' };
  }

  if (schedule.startsWith('*/')) {
    const value = Number.parseInt(schedule.slice(2), 10);
    if (Number.isFinite(value) && value > 0) {
      return { intervalMs: value * 1000 };
    }
    return { intervalMs: null, reason: 'invalid interval token' };
  }

  if (schedule === '@minute') {
    return { intervalMs: DEFAULT_INTERVAL_MS };
  }

  return { intervalMs: null, reason: 'unsupported schedule string' };
}
