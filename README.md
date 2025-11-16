# Capsule Orchestrator

Local task runner / scheduler experiments in a hardened JavaScript environment. The repo is currently focused on proving out the [Endo HardenedJS / SES](https://docs.endojs.org/documents/get-started.html) workflow and wiring up the developer experience (Biome formatting/linting, Lefthook git hooks, and TypeScript build tooling).

## Tooling

- **TypeScript**: strict configuration targeting modern Node (`pnpm run build`, `pnpm run typecheck`)
- **Biome**: formatting + linting (`pnpm run lint`, `pnpm run format`, `pnpm run lint:fix`)
- **Lefthook**: pre-commit hooks run Biome on staged files, pre-push runs `lint` + `typecheck`
- **PNPM**: package manager pinned via `packageManager` field, requires Node 20+

## SES example

The initial SES sandbox lives in `src/examples/ses-basic.ts`. It:

1. Imports `ses` and calls `lockdown()`
2. Evaluates code inside a new `Compartment`
3. Shows how intrinsics behave across compartment boundaries
4. Demonstrates passing `console` as an explicit endowment

Run it end-to-end with:

```bash
pnpm install
pnpm run example:ses
```

The script builds TypeScript and executes the compiled file (`dist/examples/ses-basic.js`), printing instrumentation that mirrors the Endo “Getting Started” guide.

## Development workflow

```bash
# format + lint
pnpm run lint
pnpm run format

# type-check only
pnpm run typecheck

# install/update Git hooks (runs automatically via "prepare")
pnpm exec lefthook install
```

When contributing new examples, follow the existing structure under `src/examples/` and ensure they are referenced by dedicated `package.json` scripts so they can be exercised easily.
