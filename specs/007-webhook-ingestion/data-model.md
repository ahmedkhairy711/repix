# Data Model: Webhook Events

## webhook_events

| Column                                      | Type         | Notes                                          |
| :------------------------------------------ | :----------- | :--------------------------------------------- |
| `id`                                        | uuid         | Primary key                                    |
| `tenant_id`                                 | uuid         | Nullable until routed; cascade from `tenants`  |
| `channel_id`                                | uuid         | Nullable; set null when the channel is deleted |
| `provider`                                  | enum         | `channel_provider`                             |
| `external_event_id`                         | varchar(255) | Unique with `provider`                         |
| `external_account_id`                       | varchar(128) | Nullable for `invalid`                         |
| `raw_payload`                               | text         | The delivery's exact body                      |
| `status`                                    | enum         | See below                                      |
| `attempts`                                  | int          | Processing attempts                            |
| `last_error_code`                           | varchar(64)  | Error name only                                |
| `received_at`, `processed_at`, `updated_at` | timestamptz  |                                                |

Status: `received` → `processing` → `processed`, or back to `received` for a retry, or `failed` at 5 attempts. `failed` → `received` on replay. `invalid` and `unroutable` are terminal.
