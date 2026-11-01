# HTTP API: Webhook Events

## `GET /api/v1/webhooks/:provider`

Public. Provider subscription check. `200` with the challenge as `text/plain`; `403` otherwise; `404` for a provider with no implementation.

## `POST /api/v1/webhooks/:provider`

Public, authenticated by signature. `200 { "received": true }`; `401` bad signature; `400` malformed JSON; `404` provider with no implementation.

## `GET /api/v1/workspaces/:workspaceId/webhook-events/failed`

Owner, Admin. Newest 100.

```json
{
  "items": [
    {
      "id": "uuid",
      "provider": "whatsapp",
      "status": "failed",
      "attempts": 5,
      "lastErrorCode": "TypeError",
      "receivedAt": "2026-11-01T10:00:00.000Z",
      "processedAt": null
    }
  ]
}
```

## `POST /api/v1/workspaces/:workspaceId/webhook-events/:eventId/replay`

Owner, Admin. `200` with the event; `404` not in this workspace; `409` not failed.
