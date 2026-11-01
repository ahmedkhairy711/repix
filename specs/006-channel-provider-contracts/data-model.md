# Data Model: Channel Provider Contracts

## channels

| Column                | Type         | Notes                                          |
| :-------------------- | :----------- | :--------------------------------------------- |
| `id`                  | uuid         | Primary key                                    |
| `tenant_id`           | uuid         | Cascade from `tenants`, indexed with `status`  |
| `provider`            | enum         | `whatsapp`, `messenger`                        |
| `external_account_id` | varchar(128) | Unique with `provider` across all tenants      |
| `display_name`        | varchar(120) |                                                |
| `status`              | enum         | `connected`, `needs_attention`, `disconnected` |
| `status_error_code`   | varchar(64)  | Nullable, provider code                        |
| `last_checked_at`     | timestamptz  | Nullable                                       |
| `connected_at`        | timestamptz  |                                                |

## channel_credentials

| Column       | Type | Notes                                                                      |
| :----------- | :--- | :------------------------------------------------------------------------- |
| `id`         | uuid | Primary key                                                                |
| `tenant_id`  | uuid | Cascade from `tenants`                                                     |
| `channel_id` | uuid | Unique, cascade from `channels`                                            |
| `ciphertext` | text | `v1.<iv>.<tag>.<data>`, base64url, authenticated with `tenantId:channelId` |

Status transitions: `connected` ⇄ `needs_attention` on status checks; either → `disconnected` on disconnect (credentials deleted); `disconnected` → `connected` on reconnect.
