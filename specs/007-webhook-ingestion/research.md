# Research: Webhook Event Ingestion

- **BullMQ directly**: lifecycle is a few lines; `@nestjs/bullmq` would add a dependency without removing logic.
- **ioredis is required**: BullMQ 6 makes it optional, and native ESM must pass built clients. Without it the worker loops on errors until memory runs out.
- **Enqueue timeout**: 2 seconds, because BullMQ also waits for a first connection when Redis is down at boot.
- **Offline queue**: disabling it on the producer makes `add` fail immediately when disconnected, instead of waiting. The worker keeps its own blocking connection.
- **Job IDs**: BullMQ forbids `:` in custom IDs, so IDs use `-`. Equal IDs dedupe live jobs.
- **Queue prefix**: includes `NODE_ENV`, so test workers never consume development jobs.
- **Rate limit exemption**: a provider may legitimately exceed the shared per-IP limit. Bad signatures end after one HMAC. An edge limit is a deployment concern.
- **Meta behavior**: the `hub.*` subscription check stays inside future providers. Nothing here is verified against Meta.
