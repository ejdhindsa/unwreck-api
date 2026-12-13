# 0003. Use Opt-Out GitHub GraphQL Discovery Keyed on Node ID

- Status: accepted
- Date: 2026-12-12

---

## Context

The main reason personal portfolios go stale is manual upkeep—every new repo, rename, archive, or deletion requires updating a config file or CMS by hand. `unwreck.dev` should reflect active public work on GitHub automatically with zero manual enrollment per project.

At the same time, not every repository belongs on the hub (forks, templates, empty scratch repos, or repos explicitly excluded), and repositories occasionally get renamed, archived, deleted, or turned private.

---

## Options Considered

1. **Opt-out scheduled GraphQL sync keyed on GitHub `node_id` (with REST for READMEs and diffs)**:
    - _Pros:_ New public repos appear automatically on the next sync cycle without touching `unwreck.dev`. Keying rows on GitHub's immutable GraphQL global `node_id` preserves PRs, commits, and cached AI summaries across renames while letting us record `previous_slugs` for `301` redirects. GraphQL fetches repo metadata, topics, languages, recent commits, and merged PRs in a handful of paginated calls instead of dozens of REST requests.
    - _Cons:_ GraphQL cannot fetch raw PR diffs or match case-insensitive README filenames reliably (`README.md` vs `readme.md` vs `README.rst`), so those two fetches still need targeted GitHub REST calls. Also requires remembering to tag throwaway public repos with `unwreck-ignore`.
2. **Opt-in discovery (only sync repos tagged `unwreck-show` or listed in a manifest)**:
    - _Pros:_ Nothing appears publicly by accident.
    - _Cons:_ Reintroduces the exact manual step that causes portfolios to fall behind whenever a new repo is pushed.
3. **GitHub Webhooks only (event-driven sync)**:
    - _Pros:_ Near-instant updates on push, PR merge, or rename.
    - _Cons:_ Requires configuring webhooks on every repository (or an org-level hook, which personal accounts lack), handling missed deliveries during downtime, and still needing a periodic reconciliation job anyway.
4. **GitHub REST API only**:
    - _Pros:_ Simple endpoints and direct access to READMEs and diffs.
    - _Cons:_ Fetching metadata, languages, commits, and merged PRs across every repo creates an N+1 request fan-out on every sync cycle.

---

## Decision

We will run a scheduled opt-out sync inside `unwreck-api` against personal public GitHub repositories only (no forks, templates, zero-commit repos, or organization repos). Repositories tagged `unwreck-ignore`—or hidden later via `/admin`—are skipped, and any previously synced repo that disappears from GitHub is purged cleanly from PostgreSQL. Rows are keyed on immutable GitHub GraphQL `node_id` so renames keep linked records and append old names to `previous_slugs`. GraphQL handles discovery and metadata pagination, while targeted REST requests fetch case-insensitive READMEs and PR/commit diffs only when SHAs change.

---

## Consequences

- **What gets easier:** Shipping a new public project puts it on `unwreck.dev` automatically within one sync cycle, renames never orphan cached data or break old dossier links, and deleting or privatizing a repo removes it cleanly.
- **What gets harder:** Any public scratch repo we do not want displayed must be tagged `unwreck-ignore` (or hidden in `/admin`), and the sync service has to combine GraphQL pagination with a couple of conditional REST calls.
- **When to revisit:** If we later decide to ingest organization repositories, or if near-instant updates matter enough to add optional webhook triggers on top of the scheduled reconciliation loop.
