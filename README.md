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
node dist/index.js run greet-user
node dist/index.js start
```

The CLI currently offers stubbed scheduling behavior: `start` seeds interval timers for tasks that declare `schedule`, and immediately runs any capsule with a `startup` trigger. The loader already shapes the SES compartment boundary but still imports plugins directly; see `WORKPLAN.md` for the follow-up work needed to finish the compartment evaluation pipeline and richer scheduling features.

## Writing Capsules
Capsules are ES modules that export a default factory accepting the safe API and returning a task object:

```js
export default (api) => ({
  name: 'example-task',
  schedule: '*/10',
  triggers: ['manual', 'interval'],
  async run() {
    api.console.log('Greetings from inside the capsule!', api.version);
  },
});
```

Drop the file inside `plugins/`, rebuild, and run `node dist/index.js list` to verify the orchestrator can see it.
