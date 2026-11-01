# Open & Resolved Product/Engineering Decisions

Tracks Execution Plan v2 §21. Do **not** assume `TBD` items inside code; resolve them in the relevant feature spec (`/speckit-clarify`) or an ADR (`docs/adr/`).

| Decision                                      | Status              | Gate / Needed Before             | Notes                                                                                             |
| :-------------------------------------------- | :------------------ | :------------------------------- | :------------------------------------------------------------------------------------------------ |
| Repository topology (Monorepo vs Split FE/BE) | **Resolved**        | Bootstrap                        | pnpm + Turborepo monorepo (`ADR-0001`), split-ready boundaries                                    |
| Frontend framework (React + Vite vs Next.js)  | **Resolved**        | Bootstrap                        | React 19 + Vite 8 SPA (`ADR-0002`)                                                                |
| Coding Agent for Spec Kit                     | **Resolved**        | Bootstrap                        | Initialized with `agy` (Antigravity skills in `.agents/skills/`) + universal `AGENTS.md`          |
| Primary user authentication method            | **Resolved**        | `002-google-oauth`               | Google OAuth 2.0 + PKCE (`S256`) only; legacy Email/Password forms & endpoints retired            |
| First target vertical (Egypt Pilot)           | **TBD**             | Pilot onboarding                 | Discovery across beauty centers, apparel, clinics, restaurants (Ashmoun / Menoufia pilot)         |
| Final Pixel-R logo SVG geometry               | **Resolved**        | Public brand launch              | Animatable vector SVG mark & wordmark in `apps/web/src/components/brand/repix-logo.tsx`           |
| Final color contrast audit (Light & Dark)     | **Pending**         | Production UI                    | Validate WCAG AA contrast on `#F5F1EF`, `#E9E4E0`, and dark surfaces                              |
| Inbox realtime transport (Polling / SSE / WS) | **Resolved**        | `010-unified-inbox`              | Polling (5 s list, 4 s thread); revisit SSE when load requires it                                 |
| File attachments in MVP                       | **Partly resolved** | `011-inbox-media-unread`         | Inbound images and stickers shown on demand, never stored; other media and sending files deferred |
| Self-serve Meta onboarding                    | **Not assumed**     | Channel release                  | Assisted onboarding acceptable for Pilot pending Meta App Review                                  |
| AI model / vendor                             | **TBD**             | `011` AI implementation          | Behind provider abstraction in `src/modules/ai/`                                                  |
| Payment provider                              | **TBD**             | `017` Paid launch                | Manual / Pilot billing acceptable in MVP                                                          |
| Hosting vendor & region                       | **TBD**             | Production deploy                | Dockerized modular monolith + managed PostgreSQL & Redis                                          |
| Egyptian PDPL (Law 151/2020) legal review     | **Pending**         | Commercial Pilot with PII        | Mandatory legal review before commercial personal data processing                                 |
| Domain & trademark clearance ("Repix")        | **Pending**         | Public launch                    | Working brand name until legal/domain check completes                                             |
| Icon library                                  | **Resolved**        | `005-ui-refresh`                 | `@solar-icons/react` (linear) through `components/ui/icons.ts`; replaces `lucide-react`           |
| Haptic feedback scope                         | **Resolved**        | `005-ui-refresh`                 | Web Vibration API on Android only; iOS and desktop use visual press feedback                      |
| Channel credential encryption                 | **Resolved**        | `006-channel-provider-contracts` | AES-256-GCM with `CREDENTIALS_ENCRYPTION_KEY` outside the database; key rotation tooling deferred |
| Raw webhook payload retention                 | **TBD**             | Commercial Pilot with PII        | Stored in `webhook_events` from `007-webhook-ingestion`; decide retention with the PDPL review    |
| Knowledge retrieval approach                  | **Resolved**        | `013-knowledge-base`             | PostgreSQL `simple` full-text search over Arabic-normalised text; no embeddings or vector DB      |
| Meta Graph API version                        | **Resolved**        | `008-whatsapp-cloud-api`         | `v25.0` via `META_GRAPH_API_VERSION`, matching the version Meta's dashboard generated for the app |
