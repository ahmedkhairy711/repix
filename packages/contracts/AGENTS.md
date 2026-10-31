# `@repix/contracts` — Shared Contracts Rules

Applies to everything under `packages/contracts/`. Inherits root [`AGENTS.md`](../../AGENTS.md).

## Purpose

`@repix/contracts` is the single wire-level contract shared between `@repix/api` and `@repix/web`:

- Domain enums & string union constants (`as const` objects + matching TypeScript types)
- Request/response DTO interfaces and pagination/error envelopes (`ApiErrorBody`, `PaginatedResponse`)
- Stable machine-readable error codes

## Strict Constraints

1. **Zero runtime framework dependencies:** Never add `@nestjs/*`, `@prisma/client`, `class-validator`, `react`, or Node-only packages here. `dependencies` in `package.json` MUST remain empty (enforced by `oxlint` `no-restricted-imports`).
2. **Pure ESM + erasable TypeScript:** Use `as const` objects instead of TypeScript `enum` declarations so consumers with `erasableSyntaxOnly` (`@repix/web`) and Node ESM (`@repix/api`) work seamlessly.
3. **No internal DB leakage:** Expose wire-safe DTO shapes only — never leak internal database fields (password hashes, encrypted channel credentials, raw webhook secrets).
4. **Spec-driven changes:** Contract changes correspond to an approved feature spec in `specs/NNN-*`. Build (`pnpm --filter @repix/contracts build`) and typecheck downstream apps (`pnpm typecheck`) whenever contracts change.
