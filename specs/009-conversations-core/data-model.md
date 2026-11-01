# Data Model: Contacts & Conversations

## contacts

`id`, `tenant_id`, `channel_id`, `external_contact_id` varchar(128), `display_name` varchar(120) nullable, timestamps. Unique (`channel_id`, `external_contact_id`).

## conversations

`id`, `tenant_id`, `channel_id`, `contact_id`, `external_conversation_id` varchar(128), `status` (`open`, `pending`, `closed`), `version` int, `last_message_at`, `last_inbound_at`, timestamps. Unique (`channel_id`, `external_conversation_id`); index (`tenant_id`, `status`, `last_message_at`).

## messages

`id`, `tenant_id`, `channel_id`, `conversation_id`, `external_message_id` varchar(255) nullable, `direction` (`inbound`, `outbound`), `source` (`customer`, `agent`, `ai`, `external`), `type` (`text`, `attachment`, `unsupported`), `text`, `attachments` jsonb, `delivery_status` (`pending`, `sent`, `delivered`, `read`, `failed`, null for inbound), `delivery_error_code`, `occurred_at`, timestamps. Unique (`channel_id`, `external_message_id`); index (`conversation_id`, `occurred_at`).

Delivery moves forward only: `pending` → `sent` → `delivered` → `read`; `failed` only from `pending` or `sent`.

All rows cascade from their tenant and channel.
