# HTTP API: Inbox

All routes: `/api/v1/workspaces/:workspaceId/conversations`, session and membership required, all roles. Another workspace's conversation ID returns `404 CONVERSATION_NOT_FOUND`.

| Method | Path                             | Body or query                            | Success                                           | Errors                                                             |
| :----- | :------------------------------- | :--------------------------------------- | :------------------------------------------------ | :----------------------------------------------------------------- |
| GET    | `/`                              | `status` (default `open`), `q`, `cursor` | `200 ConversationListDto`                         | `400` bad cursor                                                   |
| GET    | `/:id`                           |                                          | `200 ConversationDetailDto` (latest 200 messages) | `404`                                                              |
| POST   | `/:id/messages`                  | `{ text, clientMessageId }`              | `201 MessageDto`, pending                         | `400`, `404`, `409 CHANNEL_UNAVAILABLE`, `422 REPLY_WINDOW_CLOSED` |
| POST   | `/:id/messages/:messageId/retry` |                                          | `200 MessageDto`                                  | `404`, `409 MESSAGE_NOT_RETRYABLE`                                 |
| PATCH  | `/:id`                           | `{ status, expectedVersion }`            | `200 ConversationSummaryDto`                      | `400`, `404`, `409 CONVERSATION_VERSION_CONFLICT`                  |

Shapes are in `packages/contracts/src/inbox.ts`.
