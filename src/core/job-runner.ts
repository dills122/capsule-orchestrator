import { randomUUID } from 'node:crypto';

import type { CapsuleTask, RunContext } from './registry.js';

export interface RunOptions {
  metadata?: Record<string, unknown>;
}

export interface RunResult {
  task: string;
  startedAt: Date;
  finishedAt: Date;
  context: RunContext;
  success: boolean;
  error?: unknown;
}

/**
 * Executes the provided capsule task, enriching it with a run context that contains
 * a unique invocation ID and metadata describing the trigger.
 */
export async function runTask(task: CapsuleTask, options: RunOptions = {}): Promise<RunResult> {
  const startedAt = new Date();
  const context: RunContext = {
    invocationId: randomUUID(),
    metadata: Object.freeze({
      trigger: options.metadata?.trigger ?? 'manual',
      ...options.metadata,
    }),
  };
  console.log(`[runner] starting task: ${task.name}`, context.metadata);

  try {
    await task.run(context);
    console.log(`[runner] completed task: ${task.name}`);
    return {
      task: task.name,
      startedAt,
      finishedAt: new Date(),
      context,
      success: true,
    };
  } catch (error) {
    console.error(`[runner] task failed: ${task.name}`, error);
    return {
      task: task.name,
      startedAt,
      finishedAt: new Date(),
      context,
      success: false,
      error,
    };
  }
}
