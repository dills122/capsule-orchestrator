import { promises as fs } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { performance } from 'node:perf_hooks';

import type { SafeApi } from '../api/safe-api.js';
import { createSafeApi } from '../api/safe-api.js';
import type { CapsuleTask } from './registry.js';

const defaultPluginDirectory = path.resolve(process.cwd(), 'plugins');

/**
 * Reads the plugin directory, instantiates each capsule inside a newly created compartment,
 * and returns the list of successfully loaded tasks.
 */
export async function loadCapsules(pluginDirectory: string = defaultPluginDirectory): Promise<CapsuleTask[]> {
  const start = performance.now();
  console.log(`[loader] scanning ${pluginDirectory}`);
  const entries = await readPluginDirectory(pluginDirectory);
  const tasks: CapsuleTask[] = [];
  const seenNames = new Set<string>();

  for (const entry of entries) {
    const timerStart = performance.now();
    const fullPath = path.join(pluginDirectory, entry);
    const capsuleName = path.parse(entry).name;

    try {
      const task = await instantiateCapsule(fullPath, capsuleName);
      validateTask(task, seenNames, fullPath);
      seenNames.add(task.name);
      tasks.push(task);
      const duration = performance.now() - timerStart;
      console.log(`[loader] capsule "${task.name}" loaded in ${duration.toFixed(1)}ms`);
    } catch (error) {
      const duration = performance.now() - timerStart;
      console.error(`[loader] failed to load capsule ${entry} after ${duration.toFixed(1)}ms`, error);
    }
  }

  const total = performance.now() - start;
  console.log(`[loader] loaded ${tasks.length}/${entries.length} capsule(s) in ${total.toFixed(1)}ms`);
  return tasks;
}

/**
 * Evaluates a single capsule file inside a Compartment and returns the constructed task.
 * This function rewrites the ES module default export so that it can be evaluated via `Compartment#evaluate`.
 */
async function instantiateCapsule(filePath: string, capsuleName: string): Promise<CapsuleTask> {
  const safeApi = createSafeApi({ capsuleName });

  const compartment = new Compartment({ console: safeApi.console }, {}, { name: capsuleName });
  const source = await fs.readFile(filePath, 'utf8');
  const factorySource = transformModuleToFactory(source, filePath);
  const factory = compartment.evaluate(factorySource) as CapsuleFactory | undefined;

  if (typeof factory !== 'function') {
    throw new TypeError(`Capsule at ${filePath} does not export a default factory`);
  }

  const task = factory(safeApi);
  if (!task?.name || typeof task.run !== 'function') {
    throw new TypeError(`Capsule ${capsuleName} produced an invalid task shape`);
  }

  return task;
}

/** Confirms that task metadata is present and does not collide with already loaded tasks. */
function validateTask(task: CapsuleTask, seenNames: Set<string>, filePath: string): void {
  if (typeof task.name !== 'string' || task.name.trim().length === 0) {
    throw new TypeError(`[loader] capsule at ${filePath} produced a task with an invalid name`);
  }

  if (seenNames.has(task.name)) {
    throw new Error(`[loader] duplicate task name detected: ${task.name}`);
  }

  if (task.schedule !== undefined && typeof task.schedule !== 'string') {
    throw new TypeError(`[loader] task ${task.name} has a non-string schedule value`);
  }

  if (task.triggers !== undefined) {
    if (!Array.isArray(task.triggers) || !task.triggers.every((trigger) => typeof trigger === 'string')) {
      throw new TypeError(`[loader] task ${task.name} has invalid triggers; expected string array`);
    }
  }
}

/** Returns the list of plugin files in the directory, filtering for `.js` files only. */
async function readPluginDirectory(pluginDirectory: string): Promise<string[]> {
  try {
    const files = await fs.readdir(pluginDirectory, { withFileTypes: true });
    return files.filter((entry) => entry.isFile() && entry.name.endsWith('.js')).map((entry) => entry.name);
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      console.warn(`[loader] plugin directory not found at ${pluginDirectory}`);
      return [];
    }
    throw error;
  }
}

/**
 * Temporary helper that replaces `export default` with `return` so the module can be wrapped
 * and executed via `Compartment#evaluate`. The TODO is to switch to Endo's compartment loader.
 */
function transformModuleToFactory(source: string, filePath: string): string {
  const defaultExportRegex = /export\s+default/;
  if (!defaultExportRegex.test(source)) {
    throw new Error(`[loader] capsule ${filePath} missing \"export default\" declaration`);
  }

  const factoryBody = source.replace(defaultExportRegex, 'return ');
  return `(function () {\n${factoryBody}\n})();`;
}

type CapsuleFactory = (api: SafeApi) => CapsuleTask;
