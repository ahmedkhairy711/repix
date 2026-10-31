# Repix — Brand & UI Guidelines (v1.0)

Visual reference: [`assets/repix-brand-identity-v1.jpg`](./assets/repix-brand-identity-v1.jpg) and [`../product/execution-plan.md`](../product/execution-plan.md) §5.

## 1. Brand Positioning

- **Name:** Repix (working brand name)
- **Promise / Tagline:** _Conversations into Customers._
- **Personality:** Confident, clear, modern, helpful, operationally calm.
- **Visual Direction:** Structured Deep Navy (`#20203F`) + Warm Off-White (`#F5F1EF`) foundation, accented with Purple (`#7C3AED`) and Lavender (`#EDE9FE`) for primary actions and AI moments.
- **Mark:** Geometric Pixel-R (three rounded square pixels forming the left stem + clean `R` bowl/leg). Implemented as clean SVG (`RepixLogo` / `RepixMark`), never raster images in UI chrome.

## 2. Core UI Principles

1. **Purple Restraint:** Use Purple strictly for primary CTAs, active navigation/selection states, and AI surfaces — never flood every element with purple.
2. **Operational Clarity Over Decoration:** Minimal SaaS surfaces, subtle elevation, crisp borders (`#D6D2CE` light / `#34354D` dark). Limit gradients to AI indicators or hero brand moments; avoid heavy glassmorphism on workspace tables/timelines.
3. **Status = Icon + Text + Color:** Never rely on color alone to show message delivery, AI vs Human handoff, or channel health.
4. **True Bilingual UX (Arabic RTL + English LTR):**
   - English UI, headings & numbers: **Inter** (`400`, `500`, `600`, `700`)
   - Arabic UI & copy: **IBM Plex Sans Arabic** (`400`, `500`, `600`, `700`)
   - Build layouts with logical CSS properties (`start`/`end`, `ms`/`me`, `ps`/`pe`) so RTL feels native rather than mechanically flipped.
5. **Accessibility Baseline:** Keyboard-complete controls, visible `:focus-visible` outlines, WCAG AA contrast verification before production release, explicit form labels, and `prefers-reduced-motion` support.

## 3. Design System Component Inventory (MVP)

- **Foundations:** Button (`primary`, `secondary`, `outline`, `destructive`, `ghost`), Input, Textarea, Select, Search, Checkbox, Radio, Switch, Tabs, Segmented Control, Badge, Status Indicator, Avatar, Dropdown, Popover, Tooltip, Modal/Dialog, Drawer, Toast/Alert, Data Table, Pagination, Empty State, Skeleton.
- **Domain Primitives:** Conversation List Item, Message Bubble (`contact` / `agent` / `ai` / `system`), Message Composer, Lead Card, Agent Assignment Selector, AI Status / Confidence / Handoff Banner, Channel Connection Card & Health Indicator.
