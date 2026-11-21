# Feature Specification: 022-inbox-ai-auto-reply

## Problem & Product Goal

Spec `021-inbox-grounded-ai-reply` gave human agents an on-demand grounded AI draft assistant in the Unified Inbox. However, SMB teams using Repix ("Conversations into Customers") also need safe, opt-in **24/7 automatic replies** on inbound WhatsApp/Messenger messages so customers receive instant, accurate answers from approved Knowledge Entries even outside working hours — while strictly honoring human takeover and fail-closed safety guarantees (Constitution §3.5 & §3.6).

## Requirements

1. **Workspace Opt-In (`autoReplyEnabled`):**
   - Disabled (`false`) by default for every workspace (`tenant_ai_configs.auto_reply_enabled`).
   - Only `owner` and `admin` roles may toggle it in Workspace AI Settings (`PATCH /api/v1/workspaces/:workspaceId/ai/config`).
2. **Async & Idempotent Execution (Constitution §3.5):**
   - Inbound webhook ingestion MUST remain fast and never invoke the LLM inline.
   - When an inbound customer text message is stored, `ConversationIngestionService` checks whether `autoReplyEnabled` is true and the conversation is not AI-paused (`aiPausedAt === null`), and if so enqueues a deduplicated BullMQ job (`inbox-ai-reply` queue, keyed by `inboundMessageId`).
3. **Fail-Closed Grounding & Automatic Human Handoff (Constitution §3.6):**
   - The worker delegates drafting to `InboxAiService.suggestReply()`.
   - When `handoffRecommended === true` (customer requested a human, sensitive/medical/legal topic, zero approved KB matches, or closed thread), the worker pauses AI on that conversation (`aiPausedAt = now`, `aiPauseReason = handoffReason`, `version += 1`) and sends **no** AI message.
   - When a grounded reply is produced, the worker performs an atomic pre-send re-check inside PostgreSQL: the conversation MUST still be non-closed, `aiPausedAt IS NULL`, `version === initialVersion`, and no outbound agent message may have arrived after the triggering inbound message.
   - Outbound AI replies are stored with `source = 'ai'`, `deliveryStatus = 'pending'`, and deterministic `clientMessageId = "ai-reply:<inboundMessageId>"` (preventing duplicate sends on retries) before queueing on `OutboundMessageQueue`.
4. **Instant Human Override & Pause/Resume Controls (Constitution §3.6):**
   - Sending any manual agent reply (`POST /conversations/:id/messages`) immediately pauses AI on that conversation (`aiPausedAt = now`, `aiPauseReason = 'agent_takeover'`, `version += 1`), invalidating any in-flight AI auto-reply job.
   - Agents/Admins/Owners can manually pause or resume AI on a conversation via `PATCH /api/v1/workspaces/:workspaceId/conversations/:conversationId/ai-state` with optimistic concurrency (`expectedVersion`).
5. **Automatic Lead Signal Capture:**
   - When `InboxAiService` detects a customer phone number (`extractedLeadSignals.phone`) during auto-reply processing and the conversation has no `Lead` yet, Repix automatically creates a `new` Lead with an activity note recording the detected phone number (never overwriting human-managed leads).
6. **Transparent Inbox & Settings UX (AR/EN):**
   - Outbound messages with `source === 'ai'` display a clear `"Repix AI"` badge in `MessageBubble`.
   - `ConversationThread` shows an AI status banner/button when AI is paused (with reason + 1-click **"Resume AI"**) and a **"Pause AI"** control when active.
   - `AiSettingsPage` provides a clear opt-in toggle for **Inbox AI Auto-Reply** with safety copy.

## Non-Goals

- Sending free-form outbound messages outside the 24-hour Meta reply window (WhatsApp templates remain out of scope).
- Auto-answering voice notes or images without text captions.
