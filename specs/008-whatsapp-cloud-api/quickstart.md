# Quickstart: WhatsApp POC

1. Fill `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and `WHATSAPP_BUSINESS_ACCOUNT_ID` in `apps/api/.env`.
2. `pnpm --filter @repix/api build`, then from `apps/api`:
   - `pnpm whatsapp:poc workspaces` lists workspace IDs.
   - `pnpm whatsapp:poc connect <workspaceId>` connects the test number. Run it again when the temporary token is renewed.
   - `pnpm whatsapp:poc status <workspaceId>` checks health.
   - `pnpm whatsapp:poc reply <workspaceId> <text>` replies to the latest inbound message.
3. Expose port 3000 over HTTPS and set the callback URL `https://<host>/api/v1/webhooks/whatsapp` with the verify token in Meta, subscribed to `messages`.
