# 0001. Split unwreck-api and unwreck-web with an OpenAPI 3.1 Contract

- Status: accepted
- Date: 2026-12-12

---

## Context

`unwreck.dev` consists of a Node.js backend (`unwreck-api`) that handles GitHub syncing, PostgreSQL queries, and background jobs, paired with a Vue 3 SPA (`unwreck-web`). Down the line, `ekamjot.me` and other clients should also be able to call `/api/...` endpoints without being tied to the `unwreck.dev` frontend.

On the deployment side, backend updates run database migrations and recreate the API container, while frontend updates only swap a static bundle. Keeping the API contract typed between backend and frontend without manually maintaining duplicate TypeScript interfaces is the main constraint.

---

## Options Considered

1. **Two separate repositories (`unwreck-api` and `unwreck-web`) linked by OpenAPI 3.1**:
    - _Pros:_ Independent CI/CD pipelines so static frontend deploys never interrupt a running API or sync job, clean repo separation for showcasing `unwreck-api` on its own dossier, and a language-agnostic OpenAPI 3.1 contract that works for `unwreck-web`, `ekamjot.me`, and interactive API docs.
    - _Cons:_ Cross-stack features require two coordinated PRs (API first, then frontend type sync), and breaking changes need additive evolution or a versioned `/api/v2` namespace rather than an atomic single-commit rename.
2. **Single monorepo (`pnpm` workspaces + shared `packages/types`)**:
    - _Pros:_ Atomic cross-stack PRs and direct TypeScript imports between backend and frontend with no code generation step.
    - _Cons:_ Couples frontend and backend release pipelines, encourages sharing internal implementation types across the network boundary, and still requires generating an OpenAPI spec later for external consumers and public API docs.
3. **Two separate repositories with hand-written TypeScript interfaces**:
    - _Pros:_ Zero codegen setup up front.
    - _Cons:_ Interfaces inevitably drift from runtime route responses over time, turning contract mismatches into runtime bugs instead of compile-time errors.

---

## Decision

We will keep `unwreck-api` and `unwreck-web` in separate repositories and treat the generated OpenAPI 3.1 specification as the single contract between them. `unwreck-api` defines route schemas with Zod (`fastify-type-provider-zod`), compiles them through `@fastify/swagger`, and commits `openApiSpec.json` with a CI drift check. `unwreck-web` runs `openapi-typescript` to commit `src/api/generatedSchema.d.ts` for reproducible builds and calls the API through `openapi-fetch`. Endpoints live under `/api/...` with additive changes by default (introducing `/api/v2/...` only if a breaking version is ever needed), and `unwreck-api` always deploys before `unwreck-web`.

---

## Consequences

- **What gets easier:** Frontend and backend deploy independently, breaking schema changes surface as `vue-tsc` errors in `unwreck-web` before shipping, and `/api/openapi.json` doubles as live documentation for `/colophon` and future consumers.
- **What gets harder:** Adding a new endpoint and consuming it in the UI takes two PRs in sequence, and renaming or removing a response field requires a deprecation step or `/api/v2`.
- **When to revisit:** If cross-repo coordination slows down iteration noticeably or if multiple TypeScript apps end up needing shared runtime code beyond HTTP contracts.
