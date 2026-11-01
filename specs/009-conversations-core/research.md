# Research: Conversations Core

- **Late events**: the POC saw statuses out of order within a second, so timestamps and delivery status use conditional updates rather than overwrite.
- **Concurrent first messages**: Prisma upserts can raise a unique violation under concurrency. The queue's retry resolves it, which is simpler than custom conflict handling.
- **Outbound echoes**: providers may report messages sent outside Repix; these are stored as `external` and `sent`.
