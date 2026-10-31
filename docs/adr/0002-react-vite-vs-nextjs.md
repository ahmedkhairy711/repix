# ADR-0002: Use React 19 + Vite 8 SPA Instead of Next.js for the Product Application

- **Status:** Accepted
- **Date:** 2026-10-31
- **Context:** Execution Plan v2 (§5, §6, §7, §13)

## Context

Before scaffolding the frontend (`apps/web`), we evaluated **Next.js (App Router / SSR / React Server Components)** vs **React 19 + TypeScript + Vite 8 (SPA)** against Repix's product surface and backend architecture.

## Evaluation

| Criterion                                | React 19 + Vite 8 (SPA)                                                                                                                                                   | Next.js (App Router / SSR)                                                                                                                     |
| :--------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------- |
| **SEO / Public pages needed in app?**    | **No.** All 16 product screens (§13: Auth, Onboarding, Unified Inbox, Leads, Knowledge Base, AI Playground, Channels, Admin) sit behind login and tenant RBAC.            | Optimizes public crawlable content that an authenticated B2B inbox does not expose.                                                            |
| **Backend authority & Tenant Isolation** | **Single backend (`@repix/api` NestJS).** Every query, guard, `tenant_id` check, BullMQ queue, and Meta webhook lives in one place (Constitution Principles I & VII).     | Introduces a second server tier (RSC / Server Actions / Route Handlers), creating risk of split auth/tenant checks or duplicated API proxying. |
| **Realtime Inbox & RTL Ergonomics**      | Pure client state for high-frequency conversation timelines, optimistic composer states, and instant Arabic RTL ↔ English LTR switching without SSR hydration mismatches. | Hydration boundary management adds overhead for stateful chat layouts and client-driven direction/theme preferences.                           |
| **Build Speed & Hosting Cost**           | Sub-second Vite HMR & builds; outputs static files (`dist/`) served cheaply from any CDN while talking to `/api/v1`.                                                      | Requires running and scaling a second Node/serverless compute runtime alongside NestJS.                                                        |
| **Alignment with Execution Plan v2**     | Matches §6 Technology Stack (`React + TypeScript + Vite` + `Tailwind CSS + shadcn/ui`).                                                                                   | Deviates from §6 without a product requirement justifying SSR.                                                                                 |

## Decision

1. Build `@repix/web` (`apps/web`) with **React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + shadcn/ui** as a pure client SPA communicating with `@repix/api` over versioned REST (`/api/v1`).
2. When Repix reaches **Phase 8 (Commercial Readiness)** and needs an SEO-indexed public marketing site (`repix.ai` landing, pricing, docs), add it as a separate lightweight workspace app (e.g., `apps/marketing` using Astro or static Next.js) without coupling marketing SSR into the mission-critical Unified Inbox app.

## Consequences

- **Positive:** Simpler mental model, one authoritative security perimeter (`@repix/api`), zero SSR hydration bugs in RTL/chat views, instant builds, and minimal hosting cost during Pilot.
- **Trade-off:** Public marketing SEO is intentionally decoupled from `apps/web` and deferred until public commercial launch.
