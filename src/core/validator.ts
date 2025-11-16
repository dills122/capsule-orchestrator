import type { CapsuleTask } from './registry.js';
import { resolveSchedule } from './scheduler.js';

export type ValidationLevel = 'info' | 'warning' | 'error';

export interface ValidationIssue {
  task: string;
  level: ValidationLevel;
  message: string;
}

export interface ValidationReport {
  issues: ValidationIssue[];
  hasErrors: boolean;
}

/**
 * Runs a series of lightweight checks against the provided tasks and returns a validation report.
 * This is invoked by the CLI `validate` command so users can inspect schedules without executing tasks.
 */
export function validateTasks(tasks: CapsuleTask[]): ValidationReport {
  const issues: ValidationIssue[] = [];

  for (const task of tasks) {
    const scheduleCheck = resolveSchedule(task.schedule);
    if (task.schedule && !scheduleCheck.intervalMs) {
      issues.push({
        task: task.name,
        level: 'error',
        message: `invalid schedule "${task.schedule}" (${scheduleCheck.reason ?? 'unknown reason'})`,
      });
    } else if (!task.schedule) {
      issues.push({
        task: task.name,
        level: 'warning',
        message: 'no schedule specified (will only run on triggers)',
      });
    }

    if (!task.triggers?.length) {
      issues.push({
        task: task.name,
        level: 'warning',
        message: 'no triggers defined; task cannot be invoked manually or automatically',
      });
    }

    if (!task.namespace) {
      issues.push({
        task: task.name,
        level: 'warning',
        message: 'namespace missing; consider adopting namespace/name@version format',
      });
    }
  }

  return {
    issues,
    hasErrors: issues.some((issue) => issue.level === 'error'),
  };
}
