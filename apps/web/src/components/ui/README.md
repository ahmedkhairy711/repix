# Design System Primitives (`src/components/ui`)

Holds reusable UI primitives built on `shadcn/ui` (`components.json`) and wired strictly to Repix semantic tokens in [`src/styles/globals.css`](../../styles/globals.css).

- Add primitives as needed by an approved feature spec (e.g. `pnpm --filter @repix/web dlx shadcn@latest add button dialog`).
- Verify every added primitive uses Repix's 2027 radius scale (`rounded-sm` `12px` for buttons, `rounded-xs`/`rounded-sm` for inputs, `rounded-md`/`rounded-lg` for cards/dialogs) and CSS logical properties (`ms-*`/`me-*`/`ps-*`/`pe-*`/`start-*`/`end-*`) for Arabic RTL support.
