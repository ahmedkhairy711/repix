# Feature Specification: 023-messenger-channel-provider

## Problem & Product Goal

Repix promises a unified inbox for both **WhatsApp Business Cloud API** and **Facebook Messenger Platform**. Until now, only `WhatsAppProvider` implemented `ChannelProvider`, Messenger had no provider implementation, and workspace admins had no self-serve UI or HTTP endpoints to connect, check health, or disconnect WhatsApp/Messenger channels.

## Requirements

1. **Official Meta Messenger Platform Provider (`MessengerProvider`):**
   - Implements `ChannelProvider` (`kind = ChannelProviderKind.Messenger`) using the official Meta Graph API (Constitution §3.4 — never scraping or browser automation).
   - Verifies Meta HMAC-SHA256 webhook signatures (`x-hub-signature-256`) with `timingSafeEqual` and handles `GET /api/v1/webhooks/messenger` subscription verification (`hub.mode=subscribe`, `hub.verify_token`, `hub.challenge`).
   - Normalizes Meta Page webhook events (`object: 'page'`): inbound customer text/attachments/stickers/postbacks, outbound page echoes (`is_echo: true`), and delivery receipts (`delivery.mids`), throwing `InvalidChannelPayloadError` on malformed payloads.
   - Sends outbound text via `POST /{graphApiVersion}/{pageId}/messages` (`messaging_type: 'RESPONSE'`) with `Authorization: Bearer <pageAccessToken>` (never in URL or body) and classifies transient vs permanent Meta error codes.
   - Checks channel health via `GET /{graphApiVersion}/{pageId}?fields=id,name`.
   - Fetches media attachments strictly from HTTPS Meta CDN hosts (`.fbsbx.com` / `.fbcdn.net`) with `redirect: 'error'` and `maxBytes` enforcement (SSRF & DoS defense).
   - Registered automatically in `ChannelsModule` alongside `WhatsAppProvider` when `META_APP_SECRET` and `META_WEBHOOK_VERIFY_TOKEN` are configured.
2. **24-Hour Messenger Standard Messaging Window:**
   - Enforces Meta Messenger Platform's 24-hour standard messaging window (`messaging_type: 'RESPONSE'`) in `replyWindow()`.
3. **Self-Serve Channels Management API (`ChannelsController`):**
   - `POST /api/v1/workspaces/:workspaceId/channels` (`owner` / `admin` only, CSRF-protected) — connects or reconnects a WhatsApp or Messenger channel with encrypted credentials (never returning tokens).
   - `POST /api/v1/workspaces/:workspaceId/channels/:channelId/refresh` (`owner` / `admin` only) — checks live provider health.
   - `DELETE /api/v1/workspaces/:workspaceId/channels/:channelId` (`owner` / `admin` only) — disconnects channel and wipes encrypted credentials.
4. **Self-Serve Channels Page (`@repix/web`):**
   - Route `/app/settings/channels` linked in Workspace Navigation (`AR/EN`).
   - Displays connected WhatsApp & Messenger channels, live status badges (`Connected`, `Needs attention`, `Disconnected`), webhook callback URLs (`/api/v1/webhooks/whatsapp`, `/api/v1/webhooks/messenger`) with 1-click copy, Owner/Admin Connect form, Refresh Health button, and Disconnect confirmation dialog.
   - Agents see a clean read-only view without mutation controls.
5. **Security & Testing:**
   - Full `runChannelProviderContractSuite` + Messenger-specific unit tests.
   - Live PostgreSQL E2E test (`messenger.e2e-spec.ts`) verifying signed Messenger webhook ingestion → conversation creation → grounded AI suggestion, plus HTTP channel connect/refresh/disconnect RBAC (`agent` → `403`) and cross-tenant isolation (`403` / `404`).
