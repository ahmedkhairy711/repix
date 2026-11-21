-- Add per-conversation AI auto-reply pause state and workspace-level opt-in flag (`022-inbox-ai-auto-reply`).
ALTER TABLE "conversations"
  ADD COLUMN "ai_paused_at" TIMESTAMPTZ(6),
  ADD COLUMN "ai_pause_reason" VARCHAR(64);

ALTER TABLE "tenant_ai_configs"
  ADD COLUMN "auto_reply_enabled" BOOLEAN NOT NULL DEFAULT false;
