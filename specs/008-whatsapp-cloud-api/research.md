# Research: WhatsApp Cloud API

Verified live on 2026-11-01 against the Replix app and its test number:

- A read of the phone number ID returned 200 with a `v26.0` default; `v23.0` also answered. The dashboard generates `v25.0`, used here.
- The test WhatsApp account was already subscribed to an app.
- A `hello_world` template sent from the dashboard reached the tester.

Live POC on 2026-11-01 through a temporary tunnel:

- Webhooks were not delivered until the app itself was subscribed with `POST /{waba-id}/subscribed_apps`. The test account was only subscribed to Meta's "WA DevX Webhook Events 1P App". Connect flows must subscribe the app.
- An inbound text was verified, routed, and processed on the first attempt, confirming the webhook shape and `metadata.phone_number_id` routing below.
- A free-text reply inside the 24-hour window was delivered.
- `sent`, `delivered`, and `read` statuses arrived out of order within one second, confirming status events need `occurredAt` ordering and the `<id>:<status>` event IDs.

Taken from Meta's documentation, confirmed by the POC where noted above:

- Webhook shape: `object: whatsapp_business_account`, `entry[].changes[]` with `field: messages`, `value.metadata.phone_number_id`, `value.contacts[]`, `value.messages[]`, `value.statuses[]`.
- Retryable error codes: 1, 2, 4, 80007, 130429, 131016, 133004, plus HTTP 429 and 5xx.
- Free-form text only delivers inside the 24-hour window after the customer's last message.
