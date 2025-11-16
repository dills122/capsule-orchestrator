import 'ses';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

import type { SafeApi } from '../api/safe-api.js';
import { createSafeApi } from '../api/safe-api.js';
import type { CapsuleTask } from './registry.js';

export interface LoadedCapsule {
  filePath: string;
  task: CapsuleTask;
}

const defaultPluginDirectory = path.resolve(process.cwd(), 'plugins');

export async function loadCapsules(pluginDirectory: string = defaultPluginDirectory): Promise<CapsuleTask[]> {
  const entries = await readPluginDirectory(pluginDirectory);
  const tasks: CapsuleTask[] = [];

  for (const entry of entries) {
    const fullPath = path.join(pluginDirectory, entry);
    const capsuleName = path.parse(entry).name;

    try {
      const task = await instantiateCapsule(fullPath, capsuleName);
      tasks.push(task);
    } catch (error) {
      console.error(`[loader] failed to load capsule ${entry}`, error);
    }
  }

  return tasks;
}

async function instantiateCapsule(filePath: string, capsuleName: string): Promise<CapsuleTask> {
  const safeApi = createSafeApi({ capsuleName });

  const compartment = new Compartment({ console: safeApi.console });
  // TODO: wire compartment.import to evaluate plugin source inside SES boundary.
  const moduleUrl = pathToFileURL(filePath).href;
  const namespace = await import(/* webpackIgnore: true */ moduleUrl);
  const factory = namespace.default as CapsuleFactory | undefined;

  if (typeof factory !== 'function') {
    throw new TypeError(`Capsule at ${filePath} does not export a default factory`);
  }

  // Until compartmentalized evaluation is implemented we still invoke the factory directly.
  const task = factory(safeApi);

  if (!task?.name || typeof task.run !== 'function') {
    throw new TypeError(`Capsule ${capsuleName} produced an invalid task shape`);
  }

  return task;
}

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

type CapsuleFactory = (api: SafeApi) => CapsuleTask;
