# Feature Specification: 024-copilot-enterprise-deployment

## Problem & Product Goal

Pasting a JavaScript snippet into individual employee browsers is only a local demo technique and is completely impractical for real companies with 50–5,000 employees. Real B2B teams need clean, permanent, zero-maintenance deployment paths that work across every browser, device, and CRM architecture:

1. **Pillar 1 — 1-Line Declarative Auto-Init (`@repix/copilot-widget`) + Enterprise Recipes:**
   - Companies that own their CRM frontend, use Google Tag Manager (GTM), or run behind Nginx / Cloudflare deploy Repix Copilot ONCE centrally via a single HTML `<script>` tag with `data-repix-*` attributes — zero manual JS bootstrap required — automatically rolling out to all employees forever across all browsers and devices.
   - Action Studio provides copy-ready deployment recipes for **1-Line HTML / GTM**, **Chrome / Edge Enterprise Policy**, **Nginx / Cloudflare Reverse Proxy**, **React / Vue SPA**, **Custom JS SDK**, and backend adapters (`Laravel`, `Node.js`, `.NET`, `Spring Boot`).
2. **Pillar 2 — Official Enterprise Chrome / Edge Extension (`packages/chrome-extension`):**
   - Companies using closed 3rd-party SaaS CRMs (e.g., Odoo, Zoho, Salesforce, legacy on-prem ERPs without code access) deploy the official Manifest V3 **Repix Copilot Extension** once across 50–5,000 employees via **Google Workspace Admin Console (`ExtensionInstallForcelist` + Managed Storage Policy)** or **Microsoft Intune** (or 1-click self-serve Chrome profile sync for smaller teams).
   - Injects the exact same isolated `copilot-widget.v1.js` ONLY on configured CRM domains (exact or wildcard subdomain match) with zero duplicated UI and strict HTTPS/origin validation.
3. **Pillar 3 — Standalone Repix AI Assistant Portal (`/app/assistant`):**
   - Teams that do not want to touch their CRM or install browser extensions — or employees working from mobile phones — log directly into Repix (`/app/assistant`) using their authenticated workspace session.
   - A new tenant-isolated backend endpoint (`POST /api/v1/workspaces/:workspaceId/copilot/portal-session`) verifies workspace membership and role, mints a short-lived signed HS256 Host JWT for `server_act_as` (Level 3) systems using the system's encrypted `jwtSigningSecret` (or prompts for an in-memory ephemeral token for Level 2 `user_token_passthrough`), and runs the exact same audited Copilot SSE runtime with Markdown tables, CSV export, Tier 1 confirmations, and Knowledge Base search.

## Non-Goals

- Bypassing CRM authentication or storing employees' personal CRM tokens in Repix PostgreSQL.
- Publishing to Chrome Web Store automatically in CI (produces a clean, load-unpacked & zip-ready `packages/chrome-extension/dist/` build).
