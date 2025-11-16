import type { CapsuleTask } from './registry.js';

export interface RunResult {
  task: string;
  startedAt: Date;
  finishedAt: Date;
  success: boolean;
  error?: unknown;
}

export async function runTask(task: CapsuleTask): Promise<RunResult> {
  const startedAt = new Date();
  console.log(`[runner] starting task: ${task.name}`);

  try {
    await task.run();
    console.log(`[runner] completed task: ${task.name}`);
    return {
      task: task.name,
      startedAt,
      finishedAt: new Date(),
      success: true,
    };
  } catch (error) {
    console.error(`[runner] task failed: ${task.name}`, error);
    return {
      task: task.name,
      startedAt,
      finishedAt: new Date(),
      success: false,
      error,
    };
  }
}
