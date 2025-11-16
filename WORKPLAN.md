# Capsule Orchestrator Work Plan

## Purpose & Outcomes
- Provide a lightweight SES-backed runtime for executing untrusted "capsules" (plugins) in isolation.
- Deliver a CLI that can list, run, and schedule tasks sourced from local plugin files.
- Supply primitives (loader, safe API, registry, job runner, scheduler) that can be iterated into a production-ready orchestrator.
- Demonstrate how hardened compartments compose with a curated capability surface.

## SES Execution Model
1. `index.ts` performs `lockdown()` as early as possible so realms share frozen intrinsics.
2. Capsules live as `.js` modules on disk. Each capsule exports a factory accepting the provided safe API endowments.
3. The loader reads plugin text, creates a per-capsule `Compartment`, rewrites the source, and evaluates the module entirely inside that compartment boundary.
4. Factories build `task` objects (`name`, optional `schedule` + `triggers`, `run()` promise) that the host runtime can register.
5. The job runner is the only component permitted to invoke `task.run()`. It will later marshal inputs/outputs via hardened membranes.
6. The scheduler maintains interval timers and later will interpret richer cron-like directives.

## Architecture Overview
- **CLI (`src/index.ts`)**
  - Parses commands (`list`, `run`, `start`).
  - Calls the loader, registers tasks, and triggers runs or scheduling.
- **Safe API (`src/api/safe-api.ts`)**
  - Provides bound console, randomness helpers (including UUIDs), timer helpers with quotas, and a messaging stub channel surfaced via capability objects.
  - Future: gating filesystem/network, metrics channel, storage proxies.
- **Loader (`src/core/loader.ts`)**
  - Reads `/plugins`, creates SES compartments, hydrates capsules, validates task metadata, rewrites default exports to be evaluated safely.
  - TODO: swap the source rewrite for the official compartment loader / module graph tooling once Endo is wired up fully.
- **Registry (`src/core/registry.ts`)**
  - Stores all discovered tasks by name; exposes getters/enumerators.
  - Later: persistence, namespaces, and multi-tenant quotas.
- **Job Runner (`src/core/job-runner.ts`)**
  - Executes `task.run()` with logging/instrumentation.
  - Will eventually handle cancellation, timeouts, input/output envelopes.
- **Scheduler (`src/core/scheduler.ts`)**
  - Creates basic interval timers from cron-like `*/seconds` strings.
  - Future: full cron parsing, distributed coordination, durable state.
- **Plugins (`/plugins/*.js`)**
  - Demo capsules showing expected surface area and lifecycle hooks.

## Phased Implementation Tasks

### Phase 1: Runtime Hardening & Loader
- [x] Finalize SES wiring: ensure `@endo/init` (or `ses`) is initialized once, configure `lockdown` knobs.
- [x] Refine compartment instantiation so plugin modules are evaluated inside the sandbox (no host import fallback).
- [x] Validate capsule manifests (unique names, metadata schema, optional manifest files).
- [x] Instrument loader with structured diagnostics + timing data.

### Phase 2: Safe API Expansion
- [x] Split safe API into modular capabilities (logging, timers, randomness, HTTP proxies, etc.).
- [x] Add resource accounting + quota enforcement (per-capsule budget, timer limits).
- [x] Provide request/response channels for capsules (e.g., message queues or event emitters).
- [x] Document capability surface rigorously for plugin authors.

### Phase 3: Task Registry & Metadata
- [x] Persist registry contents to disk for crash recovery.
- [x] Support task versioning + compatibility negotiation surfaces (namespace/name@semver).
- [ ] Implement tagging/namespacing for multi-tenant hosts.
- [x] Add validation CLI commands (lint capsules, preview schedules, inspect metadata).

### Phase 4: Job Runner Enhancements
- [ ] Introduce run contexts (inputs, cancellation tokens, deadlines, output streams).
- [ ] Enforce execution budgets (max duration, memory/CPU heuristics, retries with backoff).
- [ ] Emit structured telemetry events for observability pipelines.
- [ ] Integrate with scheduler + registry to support batch or ad-hoc pipelines.

### Phase 5: Scheduler & Triggering
- [ ] Replace placeholder parser with cron-expression library or bespoke interpreter.
- [ ] Support additional trigger types (`startup`, `manual`, `webhook`, `filewatch`).
- [ ] Persist next-run metadata to survive restarts.
- [ ] Provide CLI/API to pause/resume tasks, inspect upcoming runs, and view histories.

### Phase 6: CLI & UX Polish
- [ ] Flesh out CLI commands (`capsule list --json`, `capsule run <name> --once`, `capsule start --watch`).
- [ ] Add spinner/progress feedback + structured logging output.
- [ ] Bundle example capsules and documentation for onboarding plugin authors.
- [ ] Consider developer mode with hot reload of plugins.

## Future Extensions & Notes
- Remote capsule registry + signing so hosts can fetch capsules securely.
- Capability negotiation for network/file access via policy bundles.
- Observability hooks (OpenTelemetry exporters, metrics dashboards, alerting integration).
- Web UI for monitoring, manual trigger dispatch, and schedule authoring.
- Multi-host orchestration: leader election, distributed queues, durable locks.
- Secrets management and vault integration for capsules needing credentials.
