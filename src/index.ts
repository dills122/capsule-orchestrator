import 'ses';
import process from 'node:process';

import { loadCapsules } from './core/loader.js';
import type { CapsuleTask } from './core/registry.js';
import { getTask, listTasks, registerTask } from './core/registry.js';
import { runTask } from './core/job-runner.js';
import { startScheduler } from './core/scheduler.js';

if (typeof lockdown === 'function') {
  lockdown();
} else {
  console.warn('[cli] lockdown() unavailable; SES not initialized');
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0] ?? 'list';

  const tasks = await bootstrapTasks();

  switch (command) {
    case 'list':
      handleList();
      break;
    case 'run': {
      const taskName = args[1];
      if (!taskName) {
        console.error('Usage: pnpm start run <task-name>');
        break;
      }
      await handleRun(taskName);
      break;
    }
    case 'start':
      handleStart(tasks);
      break;
    default:
      console.error(`Unknown command: ${command}`);
      console.log('Available commands: list, run <task>, start');
  }
}

async function bootstrapTasks(): Promise<CapsuleTask[]> {
  const tasks = await loadCapsules();
  for (const task of tasks) {
    registerTask(task);
  }
  return tasks;
}

function handleList(): void {
  const tasks = listTasks();
  if (tasks.length === 0) {
    console.log('No capsules discovered. Drop files into ./plugins to continue.');
    return;
  }

  console.log('Discovered capsules:');
  for (const task of tasks) {
    console.log(`- ${task.name}`);
    if (task.schedule) {
      console.log(`  schedule: ${task.schedule}`);
    }
    if (task.triggers?.length) {
      console.log(`  triggers: ${task.triggers.join(', ')}`);
    }
  }
}

async function handleRun(taskName: string): Promise<void> {
  const task = getTask(taskName);
  if (!task) {
    console.error(`Task not found: ${taskName}`);
    return;
  }

  await runTask(task);
}

function handleStart(tasks: CapsuleTask[]): void {
  const startTriggered = tasks.filter((task) => task.triggers?.includes('startup'));
  for (const task of startTriggered) {
    void runTask(task);
  }

  const schedulerControl = startScheduler(tasks);
  if (schedulerControl.scheduledTasks.length === 0) {
    console.log('Scheduler is idle; press Ctrl+C to exit.');
    return;
  }

  console.log('Scheduler running. Press Ctrl+C to stop.');
}

void main();
