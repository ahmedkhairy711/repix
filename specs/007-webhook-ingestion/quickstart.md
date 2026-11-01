# Quickstart: Webhook Ingestion

1. `pnpm infra:up` starts Redis; set `REDIS_URL` outside local development.
2. Register a provider (see `specs/006-channel-provider-contracts/quickstart.md`).
3. Point the provider at `https://<host>/api/v1/webhooks/<provider>`.
4. `009-conversations-core` provides the `WEBHOOK_EVENT_HANDLER` in `webhook-events.module.ts`.
