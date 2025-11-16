# Capsule Orchestrator

Capsule Orchestrator is an SES-powered task runner that discovers "capsules" (plugins) from the local `plugins/` directory, registers their tasks, and offers a CLI for listing, running, and scheduling those tasks. This repository currently ships a scaffolded runtime with clear TODOs for finishing the sandboxing and orchestration layers.

## Repository Layout
- `src/index.ts` — CLI entry point (`list`, `run <name>`, `start`).
- `src/core/` — loader, task registry, job runner, and stub scheduler.
- `src/api/safe-api.ts` — hardened capability surface that capsules receive.
- `plugins/` — sample capsules (`greet`, `log-time`, `ping`).
- `WORKPLAN.md` — phased roadmap for completing the demo.
- `src/examples/ses-basic.ts` — original SES playground script.

## Getting Started
```bash
pnpm install            # one-time dependency install
pnpm run build          # compile TypeScript to dist/
node dist/index.js list # list discovered capsules
node dist/index.js run demo/greet-user@0.1.0
node dist/index.js start
node dist/index.js validate # lint capsule metadata & schedules
```

The CLI currently offers stubbed scheduling behavior: `start` seeds interval timers for tasks that declare `schedule`, and immediately runs any capsule with a `startup` trigger. `validate` inspects the registry snapshot, verifies schedule syntax, and reports warnings/errors without executing tasks. See `WORKPLAN.md` for the follow-up work needed to finish the compartment evaluation pipeline and richer scheduling features.

## Writing Capsules
Capsules are ES modules that export a default factory accepting the safe API and returning a task object. Capsule names must follow the `namespace/name@semver` format (e.g., `demo/ping@0.1.0`) so the registry can namespace, version, and persist metadata. The safe API exposes scoped capabilities (`console`, `timers`, `randomness`, `messaging`) with per-capsule quotas applied:

```js
export default (api) => ({
  name: 'demo/example-task@0.1.0',
  schedule: '*/10',
  triggers: ['manual', 'interval'],
  async run() {
    api.console.log('Greetings from inside the capsule!', api.version);
    const id = api.randomness.uuid();
    await api.delay(500);
    api.messaging.publish('demo', { id });
  },
});
```

Drop the file inside `plugins/`, rebuild, and run `node dist/index.js list` to verify the orchestrator can see it.
