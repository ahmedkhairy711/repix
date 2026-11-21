# Feature Specification: 037 — Assistant Screen Redirects, Shimmer Skeletons & 1-Click Sample Knowledge

## Problem Statement

1. When Repix AI replies inside `/app/assistant` advising a user to configure **Knowledge Base**, **Business Profile**, or **Action Studio**, those references are plain text rather than clickable navigation actions.
2. `.repix-skeleton` currently uses a generic opacity pulse instead of a smooth directional shimmer wave, and `/app/assistant` shows a plain spinner during initial load.
3. Brand-new evaluators with zero knowledge entries still have to manually author entries before seeing a real grounded AI response with citations.

## Requirements

1. **In-Chat Screen Redirect Actions & Clickable Citations:**
   - `WorkspaceKnowledgeChatResponseDto` includes optional `actions?: WorkspaceKnowledgeActionLinkDto[]` (`{ label, to, variant }`).
   - Empty-knowledge replies greet naturally (recognizing AR/EN greetings) and return direct redirect buttons to `/app/knowledge`, `/app/settings/business`, and `/app/copilot`.
   - Grounded citation badges inside `/app/assistant` navigate directly to `/app/knowledge` (or `/app/settings/business` for business profile citations).
2. **Directional Shimmer Skeletons:**
   - Upgrade `.repix-skeleton` globally in `globals.css` to a directional gradient shimmer wave (RTL-aware, light/dark tuned, `prefers-reduced-motion` safe).
   - Render a structured shimmer skeleton in `AssistantPage` during initial load and session bootstrap instead of a centered spinner.
3. **1-Click Sample Knowledge Seeder (`POST /api/v1/workspaces/:workspaceId/knowledge/seed-sample`):**
   - Owner/Admin only (`403` for Agents and cross-tenant callers).
   - Idempotent: if the workspace already has approved entries, returns `{ createdCount: 0, skipped: true }`.
   - Seeds 4 approved realistic AR/EN entries (2 services, 1 cancellation policy, 1 FAQ) using `KnowledgeService.create(..., { approve: true })` so search indexing and audit trails work identically to manual entries.
   - Accessible directly from `/app/knowledge` empty state and `/app/assistant` ungrounded reply banner.
