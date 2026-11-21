# Repix — Design Tokens Reference

Canonical implementation lives in [`apps/web/src/styles/globals.css`](../../apps/web/src/styles/globals.css). Update tokens in `globals.css` — never hard-code hex values or pixel radii inside components.

> **WCAG 2.1 AA Verified (`029-web-code-splitting-and-wcag-audit`):** All Light and Dark text/surface pairs (≥ 4.5:1) and interactive form input borders (≥ 3.0:1, WCAG 1.4.11) are verified automatically by `apps/web/src/styles/contrast-audit.test.ts`.

## 1. Color Palette

### Brand & Neutrals (Light Mode)

| Token                              | CSS Variable           | Hex                                           | Usage                                             |
| :--------------------------------- | :--------------------- | :-------------------------------------------- | :------------------------------------------------ |
| Navy 950 (Brand Primary)           | `--color-navy-950`     | `#20203F`                                     | Sidebar, dark surfaces, primary headings on light |
| Purple (Brand Accent)              | `--color-purple-500`   | `#7C3AED`                                     | Primary buttons, AI indicators, active focus ring |
| Lavender (Accent Soft)             | `--color-lavender-100` | `#EDE9FE`                                     | Selected rows, subtle AI/active emphasis          |
| Warm 50                            | `--color-warm-50`      | `#FAF9F7`                                     | Subtle elevated warm tint                         |
| Warm Background (100)              | `--color-warm-100`     | `#F5F1EF`                                     | Main light app canvas (`--background`)            |
| Warm Surface (200)                 | `--color-warm-200`     | `#E9E4E0`                                     | Secondary muted surface (`--muted`)               |
| Warm Border (300)                  | `--color-warm-300`     | `#D6D2CE`                                     | Dividers, card & input borders (`--border`)       |
| Cool Neutral 950 / 800 / 600 / 300 | `--color-slate-*`      | `#0F1220` / `#1E293B` / `#475569` / `#CBD5E1` | Muted copy, secondary icons, subtle chrome        |
| Ink (Primary Text)                 | `--color-ink`          | `#171717`                                     | Body text on light surfaces (`--foreground`)      |
| White                              | `--color-white`        | `#FFFFFF`                                     | Cards, popovers, text on primary buttons          |

### Dark Mode Surfaces

| Token         | CSS Variable         | Hex       | Usage                                   |
| :------------ | :------------------- | :-------- | :-------------------------------------- |
| Night 950     | `--color-night-950`  | `#0F1020` | Main dark app canvas (`--background`)   |
| Night 900     | `--color-night-900`  | `#17182B` | Cards & sidebar (`--card`, `--sidebar`) |
| Elevated Navy | `--color-navy-950`   | `#20203F` | Popovers, dialogs, hover surfaces       |
| Night Border  | `--color-night-700`  | `#34354D` | Dark dividers & input borders           |
| Night Text    | `--color-night-50`   | `#F8FAFC` | Primary dark-mode text                  |
| Night Muted   | `--color-night-300`  | `#A7A8BA` | Secondary dark-mode text                |
| Purple 300    | `--color-purple-300` | `#A78BFA` | High-contrast primary accent on dark    |

### Semantic Status Colors (State Only — Never Branding)

Theme-aware semantic tokens (`@theme inline`) meeting WCAG 2.1 AA (≥ 4.5:1) across both Light (`#FFFFFF` / `#F5F1EF` / `#E9E4E0`) and Dark (`#17182B` / `#0F1020`) surfaces:

| State               | CSS Variable      | Light Hex | Dark Hex  |
| :------------------ | :---------------- | :-------- | :-------- |
| Success             | `--color-success` | `#166534` | `#4ADE80` |
| Warning             | `--color-warning` | `#92400E` | `#FBBF24` |
| Error               | `--color-error`   | `#B91C1C` | `#F87171` |
| Info                | `--color-info`    | `#1D4ED8` | `#60A5FA` |
| Destructive Surface | `--destructive`   | `#B91C1C` | `#DC2626` |
| Input Border        | `--input`         | `#8C8680` | `#6B6D8F` |

## 2. Corner Radius System (2027 Scale)

| Token  | Tailwind Class | Value   | Target Components                                   |
| :----- | :------------- | :------ | :-------------------------------------------------- |
| `2XS`  | `rounded-2xs`  | `4px`   | Compact status tags, inline code/labels             |
| `XS`   | `rounded-xs`   | `8px`   | Compact inputs, dense controls                      |
| `SM`   | `rounded-sm`   | `12px`  | **Buttons (default)**, standard inputs, small cards |
| `MD`   | `rounded-md`   | `16px`  | Standard dashboard cards, menus, popovers           |
| `LG`   | `rounded-lg`   | `20px`  | Large cards, modals, drawers                        |
| `XL`   | `rounded-xl`   | `24px`  | Hero / onboarding panels                            |
| `2XL`  | `rounded-2xl`  | `32px`  | Marketing showcase panels only                      |
| `Pill` | `rounded-pill` | `999px` | Chips, avatars, segmented pills **only**            |

## 3. Spacing & Typography

- **8pt Spacing Scale:** `4px`, `8px`, `12px`, `16px`, `24px`, `32px`, `40px`, `48px`, `64px`.
- **Fonts:**
  - `--font-sans`: `'Inter', 'IBM Plex Sans Arabic', ui-sans-serif, system-ui, sans-serif`
  - `--font-arabic`: `'IBM Plex Sans Arabic', 'Inter', ui-sans-serif, system-ui, sans-serif`
  - Weights: `400` (Regular), `500` (Medium), `600` (Semibold), `700` (Bold).

## Motion

| Token             | Value                               | Use                     |
| :---------------- | :---------------------------------- | :---------------------- |
| `--duration-fast` | `120ms`                             | Press response          |
| `--duration-base` | `200ms`                             | Hover and state changes |
| `--duration-slow` | `360ms`                             | Entrances               |
| `--ease-out-soft` | `cubic-bezier(0.22, 1, 0.36, 1)`    | Default easing          |
| `--ease-spring`   | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Icon feedback           |
