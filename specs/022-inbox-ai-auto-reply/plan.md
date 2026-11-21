# Implementation Plan: 022-inbox-ai-auto-reply

## Architecture

1. **Database Schema (Minimal Additive Migration):**
   - `conversations`: add nullable `ai_paused_at TIMESTAMPTZ(6)` and `ai_pause_reason VARCHAR(64)`.
   - `tenant_ai_configs`: add `auto_reply_enabled BOOLEAN NOT NULL DEFAULT false`.
2. **Contracts (`@repix/contracts`):**
   - Extend `WorkspaceAiConfigDto` (`autoReplyEnabled: boolean`) and `UpdateWorkspaceAiConfigInput` (`autoReplyEnabled?: boolean`).
   - Add `AiPauseReason`, `UpdateConversationAiStateInput`, and `aiPaused?: boolean` / `aiPauseReason?: string | null` on `ConversationSummaryDto`.
3. **Backend Modules (`@repix/api`):**
   - `AiConfigService` & `UpdateWorkspaceAiConfigDto`: persist and expose `autoReplyEnabled`.
   - `InboxAiReplyQueue` & `InboxAiReplyWorker`: BullMQ queue `inbox-ai-reply` following the exact non-blocking Redis pattern of `OutboundMessageQueue` / `OutboundMessageWorker`.
   - `InboxAiAutoReplyService`: orchestrates safe worker execution (`processInboundMessage(tenantId, conversationId, inboundMessageId)`), atomic pre-send version/pause/takeover verification, deterministic idempotency (`clientMessageId = ai-reply:<inboundMessageId>`), auto-pause on handoff, and automatic Lead creation when a customer phone signal is detected.
   - `ConversationIngestionService`: enqueues an `inbox-ai-reply` job after committing a newly inserted inbound text message when tenant `autoReplyEnabled` is enabled and conversation is not paused.
   - `ConversationsService` & `ConversationsController`:
     - Auto-pause AI (`aiPausedAt = now`, `aiPauseReason = 'agent_takeover'`, `version += 1`) inside `sendMessage()` when a human agent replies.
     - Add `updateAiState(tenantId, userId, conversationId, aiPaused, expectedVersion)` exposed as `PATCH :conversationId/ai-state`.
     - Allow retrying failed `ai` outbound messages or viewing `ai` sender labels cleanly.
4. **Frontend (`@repix/web`):**
   - `AiSettingsPage`: add Inbox AI Auto-Reply toggle in provider settings form + read-only display for Agents.
   - `MessageBubble`: show `"Repix AI"` sender header with `StarsMinimalisticIcon` for `source === 'ai'`.
   - `ConversationThread` & `inboxApi`: display AI paused banner with reason + 1-click Pause / Resume AI action wired to `PATCH :conversationId/ai-state`.
   - Full AR/EN i18n copy in `apps/web/src/lib/i18n/messages.ts`.
5. **Verification:**
   - Unit tests for `InboxAiAutoReplyService` (grounded auto-reply + outbound enqueue, stale version / human takeover race abort, fail-closed auto-pause on handoff, auto-lead capture on phone signal, idempotency).
   - Live PostgreSQL E2E tests in `apps/api/test/inbox-ai.e2e-spec.ts` covering `autoReplyEnabled` toggle, automatic grounded reply + Lead creation, human reply auto-pausing AI & blocking stale AI reply, manual pause/resume `PATCH :conversationId/ai-state` with 409 conflict & cross-tenant isolation.
   - Web unit tests for `AiSettingsPage` & `InboxPage` (`MessageBubble` AI label + Pause/Resume AI toggle).
   - Full `pnpm check` gate.
