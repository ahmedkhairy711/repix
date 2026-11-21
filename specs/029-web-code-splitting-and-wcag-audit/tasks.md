# Tasks: Web Route Code-Splitting & WCAG 2.1 AA Audit (029)

- [x] T001 Convert all route pages in `apps/web/src/app/router.tsx` to `React.lazy` + `Suspense` and verify zero Vite >500 kB chunk warnings
- [x] T002 Upgrade Light/Dark semantic status, destructive, and input tokens in `apps/web/src/styles/globals.css` to full WCAG 2.1 AA compliance
- [x] T003 Add automated WCAG 2.1 AA regression test `apps/web/src/styles/contrast-audit.test.ts` reading live CSS tokens from `globals.css`
- [x] T004 Update `docs/brand/design-tokens.md` and `docs/product/decisions.md`
- [x] T005 Run full monorepo CI gate (`pnpm format`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`) and commit cleanly
