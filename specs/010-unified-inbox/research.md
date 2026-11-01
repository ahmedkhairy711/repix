# Research: Unified Inbox

- **Polling over SSE**: no new infrastructure, survives proxies, and the load is small for a pilot. Intervals are 5 and 4 seconds.
- **Selection in the query string**: the shell remounts its content on path changes, so `?c=` keeps the list mounted while switching conversations.
- **Send claim**: `sending_at` marks a message as being sent; claims older than 5 minutes are treated as abandoned.
- **Status before send result**: if Meta reports `delivered` before the worker stores the message ID, the status matches nothing and is lost.
- **Contracts duplicate**: `enums.ts` held provisional `ConversationStatus`, `MessageSender`, and `ChannelProvider`. They conflicted with the confirmed contracts in the browser build, so they were removed in favor of `inbox.ts` and `channels.ts`.
