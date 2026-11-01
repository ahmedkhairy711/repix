# HTTP API: Channels

## `GET /api/v1/workspaces/:workspaceId/channels`

Roles: Owner, Admin, Agent. Requires a session and workspace membership.

`200`:

```json
{
  "items": [
    {
      "id": "uuid",
      "workspaceId": "uuid",
      "provider": "whatsapp",
      "externalAccountId": "1234567890",
      "displayName": "Noor Clinic",
      "status": "connected",
      "statusErrorCode": null,
      "lastCheckedAt": null,
      "connectedAt": "2026-11-01T10:00:00.000Z"
    }
  ]
}
```

Errors: `401` signed out, `403` another workspace. Responses never include credentials.
