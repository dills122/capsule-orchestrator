import process from 'node:process';

import { loadCapsules } from './core/loader.js';
import type { CapsuleTask } from './core/registry.js';
import { getTask, listTasks, loadRegistrySnapshot, registerTask } from './core/registry.js';
import { runTask } from './core/job-runner.js';
import { startScheduler } from './core/scheduler.js';
import { initializeSES } from './core/ses.js';
import { validateTasks } from './core/validator.js';

initializeSES();

/** Entry point for the CLI. Dispatches to the appropriate subcommand. */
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
    case 'validate':
      handleValidate();
      break;
    default:
      console.error(`Unknown command: ${command}`);
      console.log('Available commands: list, run <task>, start, validate');
  }
}

/**
 * Loads any persisted registry snapshot, hydrates capsules from disk, and returns the registered tasks.
 * The registry is the single source of truth after this function finishes running.
 */
async function bootstrapTasks(): Promise<CapsuleTask[]> {
  await loadRegistrySnapshot();
  const tasks = await loadCapsules();
  for (const task of tasks) {
    await registerTask(task);
  }
  return listTasks();
}

/** Prints the currently registered capsules and their metadata. */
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

/** Runs a single task by name, attaching metadata so downstream logs show the trigger. */
async function handleRun(taskName: string): Promise<void> {
  const task = getTask(taskName);
  if (!task) {
    console.error(`Task not found: ${taskName}`);
    return;
  }

  await runTask(task, {
    metadata: {
      trigger: 'manual',
      source: 'cli',
    },
  });
}

/** Runs startup-triggered tasks immediately and then seeds the scheduler with interval-based tasks. */
function handleStart(tasks: CapsuleTask[]): void {
  const startTriggered = tasks.filter((task) => task.triggers?.includes('startup'));
  for (const task of startTriggered) {
    void runTask(task, {
      metadata: {
        trigger: 'startup',
      },
    });
  }

  const schedulerControl = startScheduler(tasks);
  if (schedulerControl.scheduledTasks.length === 0) {
    console.log('Scheduler is idle; press Ctrl+C to exit.');
    return;
  }

  console.log('Scheduler running. Press Ctrl+C to stop.');
}

/** Lints the current registry contents and prints human-readable findings. */
function handleValidate(): void {
  const report = validateTasks(listTasks());
  if (report.issues.length === 0) {
    console.log('All registered capsules look good!');
    return;
  }

  for (const issue of report.issues) {
    console.log(`[${issue.level}] ${issue.task} -> ${issue.message}`);
  }

  if (report.hasErrors) {
    process.exitCode = 1;
  }
}

void main();
