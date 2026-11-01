# Open & Resolved Product/Engineering Decisions

Tracks Execution Plan v2 §21. Do **not** assume `TBD` items inside code; resolve them in the relevant feature spec (`/speckit-clarify`) or an ADR (`docs/adr/`).

| Decision                                      | Status                   | Gate / Needed Before             | Notes                                                                                             |
| :-------------------------------------------- | :----------------------- | :------------------------------- | :------------------------------------------------------------------------------------------------ |
| Repository topology (Monorepo vs Split FE/BE) | **Resolved**             | Bootstrap                        | pnpm + Turborepo monorepo (`ADR-0001`), split-ready boundaries                                    |
| Frontend framework (React + Vite vs Next.js)  | **Resolved**             | Bootstrap                        | React 19 + Vite 8 SPA (`ADR-0002`)                                                                |
| Coding Agent for Spec Kit                     | **Resolved**             | Bootstrap                        | Initialized with `agy` (Antigravity skills in `.agents/skills/`) + universal `AGENTS.md`          |
| Primary user authentication method            | **Resolved**             | `002-google-oauth`               | Google OAuth 2.0 + PKCE (`S256`) only; legacy Email/Password forms & endpoints retired            |
| First target vertical (Egypt Pilot)           | **TBD**                  | Pilot onboarding                 | Discovery across beauty centers, apparel, clinics, restaurants (Ashmoun / Menoufia pilot)         |
| Final Pixel-R logo SVG geometry               | **Resolved**             | Public brand launch              | Animatable vector SVG mark & wordmark in `apps/web/src/components/brand/repix-logo.tsx`           |
| Final color contrast audit (Light & Dark)     | **Pending**              | Production UI                    | Validate WCAG AA contrast on `#F5F1EF`, `#E9E4E0`, and dark surfaces                              |
| Inbox realtime transport (Polling / SSE / WS) | **TBD**                  | `009` Inbox plan                 | Start with simplest reliable option; document in F09 plan                                         |
| File attachments in MVP                       | **TBD (Default: Defer)** | `004`–`006` Channel specs        | Text-first MVP unless Pilot discovery proves blocking                                             |
| Self-serve Meta onboarding                    | **Not assumed**          | Channel release                  | Assisted onboarding acceptable for Pilot pending Meta App Review                                  |
| AI model / vendor                             | **TBD**                  | `011` AI implementation          | Behind provider abstraction in `src/modules/ai/`                                                  |
| Payment provider                              | **TBD**                  | `017` Paid launch                | Manual / Pilot billing acceptable in MVP                                                          |
| Hosting vendor & region                       | **TBD**                  | Production deploy                | Dockerized modular monolith + managed PostgreSQL & Redis                                          |
| Egyptian PDPL (Law 151/2020) legal review     | **Pending**              | Commercial Pilot with PII        | Mandatory legal review before commercial personal data processing                                 |
| Domain & trademark clearance ("Repix")        | **Pending**              | Public launch                    | Working brand name until legal/domain check completes                                             |
| Icon library                                  | **Resolved**             | `005-ui-refresh`                 | `@solar-icons/react` (linear) through `components/ui/icons.ts`; replaces `lucide-react`           |
| Haptic feedback scope                         | **Resolved**             | `005-ui-refresh`                 | Web Vibration API on Android only; iOS and desktop use visual press feedback                      |
| Channel credential encryption                 | **Resolved**             | `006-channel-provider-contracts` | AES-256-GCM with `CREDENTIALS_ENCRYPTION_KEY` outside the database; key rotation tooling deferred |
| Raw webhook payload retention                 | **TBD**                  | Commercial Pilot with PII        | Stored in `webhook_events` from `007-webhook-ingestion`; decide retention with the PDPL review    |
| Meta Graph API version                        | **Resolved**             | `008-whatsapp-cloud-api`         | `v25.0` via `META_GRAPH_API_VERSION`, matching the version Meta's dashboard generated for the app |
