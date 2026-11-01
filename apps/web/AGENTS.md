# `@repix/web` — Frontend Engineering & Design System Rules

Applies to everything under `apps/web/`. Inherits root [`AGENTS.md`](../../AGENTS.md), [`docs/brand/brand-guidelines.md`](../../docs/brand/brand-guidelines.md), and [`docs/brand/design-tokens.md`](../../docs/brand/design-tokens.md).

## 1. Architecture & Directory Layout

`@repix/web` is an authenticated React 19 + TypeScript + Vite 8 SPA styled with Tailwind CSS v4 and shadcn/ui primitives (see [`docs/adr/0002-react-vite-vs-nextjs.md`](../../docs/adr/0002-react-vite-vs-nextjs.md)).

```text
apps/web/src/
  app/                 # Root shell, providers (auth, theme, locale/dir, query), router
  components/
    ui/                # Reusable design-system primitives (shadcn/ui adapted to Repix tokens)
    brand/             # RepixLogo, RepixMark
  features/
    <feature>/         # Vertical slices: inbox, leads, contacts, knowledge, ai, channels, etc.
  hooks/               # Cross-feature React hooks
  lib/                 # HTTP client, cn(), i18n/RTL helpers, formatters
  styles/
    globals.css        # Single source of truth for Tailwind v4 @theme & semantic CSS variables
  test/                # Vitest + Testing Library setup and helpers
```

- Feature modules (`src/features/<name>/`) encapsulate their own components, hooks, and API calls. Features MUST NOT reach into another feature's internal files; lift genuinely shared primitives to `src/components/` or `src/lib/`.
- Import shared DTO types and enums from `@repix/contracts` — never duplicate backend enums or import from `@repix/api`.

## 2. Repix Brand & Design Tokens (Strict)

All colors, radii, and fonts are defined in [`src/styles/globals.css`](./src/styles/globals.css).

- **Vector Logo Only (No PNG/Raster Logos):** Never import, embed, or reference a `.png`, `.jpg`, or `.webp` file for the Repix logo or app mark. Always render `<RepixLogo />` or `<RepixMark />` from [`src/components/brand/repix-logo.tsx`](./src/components/brand/repix-logo.tsx) (or `/logo.svg` and `/favicon.svg` in static HTML metadata).
- **Never hard-code hex colors or arbitrary pixel radii** (avoid `bg-[#...]`, `rounded-[13px]`). Always use semantic token classes (`bg-background`, `bg-card`, `bg-primary`, `bg-accent`, `bg-sidebar`, `text-foreground`, `text-muted-foreground`, `border-border`).
- **Color restraint:**
  - Deep Navy (`#20203F` / `sidebar`, `secondary-foreground`) anchors structure and trust.
  - Warm Off-White (`#F5F1EF` / `background`) is the light canvas; cards sit on pure White (`#FFFFFF` / `card`).
  - Purple (`#7C3AED` light / `#A78BFA` dark / `primary`) is reserved for **primary CTAs, AI indicators, and active states** — do not paint every surface purple.
  - Semantic status colors (`success`, `warning`, `error`, `info`) indicate operational state only, never decoration.
- **2027 Corner Radius Scale:**
  - `rounded-2xs` (`4px`): tight badges/labels
  - `rounded-xs` (`8px`): inputs, compact controls
  - `rounded-sm` (`12px`): **buttons** (default button radius is `12px`, NOT pill), small cards
  - `rounded-md` (`16px`): standard cards, dropdown menus
  - `rounded-lg` (`20px`): large cards, modals/dialogs
  - `rounded-xl` (`24px`): onboarding/hero panels
  - `rounded-pill` (`999px`): chips, avatars, segmented pills **only**
  - Do not mix 5+ radii on a single screen.
- **Spacing:** Follow the 8pt scale (`4, 8, 12, 16, 24, 32, 40, 48, 64` px). Keep dashboards calm and high-signal; avoid decorative vanity charts or glassmorphism clutter.

- **Icons:** Import interface icons only from `src/components/ui/icons.ts` (Solar, linear weight). Add new icons there; do not import `@solar-icons/react` elsewhere.
- **Motion:** Use the `--duration-*` and `--ease-*` tokens and `repix-*` utilities in `globals.css`. Hover motion stays inside `(hover: hover)`, and every movement must stop under `prefers-reduced-motion`.
- **Haptics:** Use `haptic()` from `src/lib/haptics.ts`. Vibration works on Android only, so it never carries meaning alone.
- **No filler UI:** Never show placeholder metrics, status for unbuilt features, fabricated conversations, or internal vocabulary (tenant, slug, grounded) to users. A screen shows only what is true and usable today.

## 3. First-Class Arabic (RTL) & English (LTR)

Repix targets Egypt first — Arabic RTL and English LTR must both feel native:

- **Use CSS logical properties everywhere:**
  - `ms-*` / `me-*`, `ps-*` / `pe-*` instead of `ml-*` / `mr-*`, `pl-*` / `pr-*`.
  - `start-*` / `end-*` instead of `left-*` / `right-*`.
  - `text-start` / `text-end` instead of `text-left` / `text-right`.
  - `rounded-s-*` / `rounded-e-*` and `border-s` / `border-e` for directional edges.
- Directional icons (arrows, chevrons, send icons) flip in RTL (`rtl:-scale-x-100`) while symmetrical/brand icons (`RepixLogo`, checkmarks, clocks) do **not**.
- Typography switches automatically via `:lang(ar)` / `html[dir='rtl']` to `IBM Plex Sans Arabic` (`Inter` for English and tabular numbers). Keep user-facing strings externalized/ready for localization.

## 4. Mandatory UI States & Accessibility

Every interactive screen and data component MUST implement and test:

1. **Loading** (skeleton or inline spinner matching layout geometry)
2. **Empty** (clear explanation + primary next action, e.g., connect channel / add FAQ)
3. **Error** (actionable recovery / retry, safe message from `ApiErrorBody`)
4. **Disabled / Pending** (prevent double-submit on message send, takeover, or lead creation)

Accessibility checklist:

- Never convey status by color alone — always pair icon + label (e.g., channel health, AI vs Human badge, failed message state).
- Full keyboard navigation, visible `:focus-visible` ring, semantic landmarks, `<label>` associations on every form control, and `prefers-reduced-motion` compliance.
