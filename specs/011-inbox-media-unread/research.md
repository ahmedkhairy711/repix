# Research: Inbox Images & Unread

- **Media download** (Meta documentation, to confirm live): `GET /{media-id}` returns a URL valid for about 5 minutes, which must be fetched with the same token. URLs are on `lookaside.fbsbx.com`.
- **Caching**: browsers keep each image privately for 5 minutes, so polling does not refetch it.
- **Unread by arrival time**: counts compare `created_at` with the read time, both set by the server, so a customer's phone clock cannot hide messages.
