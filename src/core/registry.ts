export interface CapsuleTask {
  name: string;
  schedule?: string;
  triggers?: string[];
  run: () => Promise<void> | void;
}

const registry = new Map<string, CapsuleTask>();

export function registerTask(task: CapsuleTask): void {
  registry.set(task.name, task);
}

export function getTask(name: string): CapsuleTask | undefined {
  return registry.get(name);
}

export function listTasks(): CapsuleTask[] {
  return Array.from(registry.values());
}

export function clearRegistry(): void {
  registry.clear();
}
