import type { CapsuleTask } from './registry.js';
import { runTask } from './job-runner.js';

export interface SchedulerControl {
  scheduledTasks: string[];
  stop(): void;
}

const DEFAULT_INTERVAL_MS = 60_000;

export function startScheduler(tasks: CapsuleTask[]): SchedulerControl {
  const handles: NodeJS.Timeout[] = [];
  const scheduledTasks: string[] = [];

  for (const task of tasks) {
    const intervalMs = deriveInterval(task.schedule);
    if (!intervalMs) {
      continue;
    }

    scheduledTasks.push(task.name);
    const handle = setInterval(() => {
      void runTask(task);
    }, intervalMs);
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

function deriveInterval(schedule?: string): number | null {
  if (!schedule) {
    return null;
  }

  if (schedule.startsWith('*/')) {
    const value = Number.parseInt(schedule.slice(2), 10);
    if (Number.isFinite(value) && value > 0) {
      return value * 1000;
    }
    console.warn(`[scheduler] invalid interval token: ${schedule}`);
    return null;
  }

  if (schedule === '@minute') {
    return DEFAULT_INTERVAL_MS;
  }

  console.warn(`[scheduler] unsupported schedule string: ${schedule}`);
  return null;
}
