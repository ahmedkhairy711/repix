# Research: Channel Provider Contracts

- **Cipher**: AES-256-GCM from `node:crypto`. It authenticates data, so tampering fails, and needs no dependency. A `v1` prefix leaves room for rotation.
- **Binding**: `tenantId:channelId` as authenticated data stops a database-level row copy from working under another channel.
- **Stateless providers**: credentials are call inputs, the plan's no-argument `getConnectionStatus()` cannot serve many tenants. This is a deliberate refinement of plan §7.2.
- **Channel routing**: events carry `externalAccountId`, which F07 needs to find the owning tenant. Not listed in plan §7.2, added for that reason.
- **Fake provider location**: under `test/support/` so it can never ship or be registered in production builds.
- **Meta behavior**: nothing here is verified against Meta. F05/F06 POCs are the check.
