# ADR-0001: Use a Single pnpm + Turborepo Monorepo (Split-Ready) Instead of Separate FE/BE Repositories

- **Status:** Accepted
- **Date:** 2026-10-31
- **Context:** Execution Plan v2 (§6, §14, §19, Appendix A)

## Context

We evaluated whether to split Repix into two separate Git repositories (`repix-api` for NestJS and `repix-web` for React) or structure a single monorepo with isolated workspace packages (`apps/api`, `apps/web`, `packages/contracts`).

Key constraints from the Execution Plan:

1. **Spec-Driven Vertical Slices:** Every Spec Kit feature (`F01` through `F18`) spans database schema, NestJS API, React UI states, and end-to-end acceptance tests.
2. **Solo-founder / Small-team Velocity:** Execution Plan §19 flags solo-founder bandwidth as a primary delivery risk; keeping two repositories, two Spec Kit setups, versioned npm publishing for shared DTOs, and cross-repo PR coordination adds constant friction with zero MVP upside.
3. **Strict Domain & Security Boundaries:** Frontend and backend still need hard architectural separation so neither leaks internals into the other.

## Decision

Keep **Frontend (`apps/web`) and Backend (`apps/api`) in a single pnpm workspace + Turborepo monorepo**, sharing wire contracts exclusively through `packages/contracts`, while enforcing **split-ready package isolation**:

```text
repix/
  apps/
    api/          # @repix/api — NestJS 12 modular monolith
    web/          # @repix/web — React 19 + Vite 8 SPA
  packages/
    contracts/    # @repix/contracts — zero-dependency shared DTOs & enums
```

### Guardrails Keeping Both Apps Split-Ready

1. **Zero cross-app imports:** Enforced both by pnpm's strict `node_modules` isolation and by `oxlint` `no-restricted-imports` rules in `apps/api/.oxlintrc.json`, `apps/web/.oxlintrc.json`, and `packages/contracts/.oxlintrc.json`.
2. **Independent runtime & deploy:** `apps/api` compiles to a standalone Node bundle (`apps/api/dist`); `apps/web` compiles to static SPA assets (`apps/web/dist`) deployable to any CDN/object store without Node.
3. **Independent environment files:** `apps/api/.env` (server secrets) is completely separate from `apps/web/.env` (public `VITE_*` browser config).
4. **Single Spec Kit & CI source of truth:** `.specify/memory/constitution.md`, `specs/NNN-*`, Husky hooks, oxlint, and GitHub Actions validate contracts + API + Web atomically in every PR.

## Consequences

- **Positive:** One PR implements and verifies an entire vertical slice; shared `@repix/contracts` eliminates DTO/enum drift; Turborepo caches unchanged packages; Spec Kit `/speckit-analyze` and `/speckit-converge` can inspect the full feature across FE and BE.
- **Negative / Mitigation:** CI runs in one repository — mitigated by Turborepo task graph caching and fast Rust-based `oxlint` (<1s lint across all packages). If separate teams or access-control boundaries ever require splitting repos post-Series A, `git subtree split` on `apps/web` or `apps/api` takes minutes because no internal cross-imports exist.
