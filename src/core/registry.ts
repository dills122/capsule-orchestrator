import fs from 'node:fs/promises';
import path from 'node:path';

export interface CapsuleTask {
  /** Fully qualified capsule identifier `namespace/name@semver`. */
  name: string;
  schedule?: string;
  triggers?: string[];
  /** Optional namespace grouping (derived from name if omitted). */
  namespace?: string;
  version?: string;
  tags?: string[];
  run: (context: RunContext) => Promise<void> | void;
}

export interface RunContext {
  readonly invocationId: string;
  readonly metadata: Record<string, unknown>;
}

export interface RegistrySnapshot {
  tasks: SnapshotTask[];
  savedAt: string;
}

interface SnapshotTask {
  name: string;
  namespace?: string;
  version?: string;
  schedule?: string;
  triggers?: string[];
  tags?: string[];
}

const registry = new Map<string, CapsuleTask>();
const registryPath = path.resolve(process.cwd(), 'var/runtime/registry.json');

/**
 * Inserts a capsule task into the registry after normalizing its naming metadata
 * and persists the registry snapshot to disk.
 */
export async function registerTask(task: CapsuleTask): Promise<void> {
  const enriched = normalizeTask(task);
  registry.set(enriched.name, enriched);
  await persistRegistry();
}

/** Returns a task by its fully qualified name. */
export function getTask(name: string): CapsuleTask | undefined {
  return registry.get(name);
}

/** Returns every registered task in insertion order. */
export function listTasks(): CapsuleTask[] {
  return Array.from(registry.values());
}

/** Removes all tasks from the in-memory registry without touching the persisted snapshot. */
export function clearRegistry(): void {
  registry.clear();
}

/**
 * Reads the registry snapshot from disk (if it exists) and hydrates the in-memory registry.
 * The placeholder run() implementation blocks accidental execution for stale tasks.
 */
export async function loadRegistrySnapshot(): Promise<void> {
  try {
    const raw = await fs.readFile(registryPath, 'utf8');
    const snapshot = JSON.parse(raw) as RegistrySnapshot;
    registry.clear();
    for (const task of snapshot.tasks) {
      const restored: CapsuleTask = {
        name: task.name,
        run: async (_context: RunContext) => {
          console.warn(`[registry] run() unavailable for persisted task ${task.name}`);
        },
      };

      if (task.namespace) {
        restored.namespace = task.namespace;
      }
      if (task.version) {
        restored.version = task.version;
      }
      if (task.schedule) {
        restored.schedule = task.schedule;
      }
      if (task.triggers) {
        restored.triggers = task.triggers;
      }
      if (task.tags) {
        restored.tags = task.tags;
      }

      registry.set(task.name, restored);
    }
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return;
    }
    throw error;
  }
}

/** Serializes the current registry contents to disk for crash recovery. */
async function persistRegistry(): Promise<void> {
  await fs.mkdir(path.dirname(registryPath), { recursive: true });
  const snapshot: RegistrySnapshot = {
    savedAt: new Date().toISOString(),
    tasks: Array.from(registry.values()).map((task) => {
      const entry: SnapshotTask = {
        name: task.name,
      };
      if (task.namespace) {
        entry.namespace = task.namespace;
      }
      if (task.version) {
        entry.version = task.version;
      }
      if (task.schedule) {
        entry.schedule = task.schedule;
      }
      if (task.triggers) {
        entry.triggers = task.triggers;
      }
      if (task.tags) {
        entry.tags = task.tags;
      }
      return entry;
    }),
  };
  await fs.writeFile(registryPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
}

/** Ensures a task's name follows the namespace/name@version schema and fills in derived fields. */
function normalizeTask(task: CapsuleTask): CapsuleTask {
  validateTaskIdentity(task.name);
  const { namespace, capsule, version } = parseTaskName(task.name);
  return {
    ...task,
    namespace: task.namespace ?? namespace,
    version: task.version ?? version,
    name: `${namespace}/${capsule}@${version}`,
    run: task.run,
  };
}

const TASK_NAME_PATTERN = /^(?<namespace>[a-zA-Z0-9_.-]+)\/(?<capsule>[a-zA-Z0-9_.-]+)@(?<version>[0-9]+\.[0-9]+\.[0-9]+)$/;

/** Extracts namespace, capsule name, and version pieces from the fully qualified identifier. */
function parseTaskName(taskName: string): { namespace: string; capsule: string; version: string } {
  const match = TASK_NAME_PATTERN.exec(taskName);
  if (!match?.groups) {
    throw new Error(`Invalid task name: ${taskName}. Expected namespace/name@semver`);
  }
  const groups = match.groups as { namespace: string; capsule: string; version: string };
  return {
    namespace: groups.namespace,
    capsule: groups.capsule,
    version: groups.version,
  };
}

/** Throws if the provided name does not match the namespace/name@semver format. */
function validateTaskIdentity(taskName: string): void {
  if (!TASK_NAME_PATTERN.test(taskName)) {
    throw new Error(`Task name ${taskName} must follow namespace/name@semver`);
  }
}
