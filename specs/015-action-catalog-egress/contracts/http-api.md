# HTTP API & Transport Contract: Action Catalog & Safe Egress (`015-action-catalog-egress`)

All routes live under `/api/v1/workspaces/:workspaceId`, require `SessionAuthGuard`, `WorkspaceMembershipGuard`, `WorkspaceRoleGuard`, and `CsrfHeaderGuard` on writes. Shared types live in `packages/contracts/src/actions.ts`.

| Method   | Path                                                 | Roles               | Purpose                                                                            |
| :------- | :--------------------------------------------------- | :------------------ | :--------------------------------------------------------------------------------- |
| `GET`    | `/external-systems`                                  | Owner, Admin, Agent | List connected systems (no raw secrets)                                            |
| `GET`    | `/external-systems/:systemId`                        | Owner, Admin, Agent | Read one connected system                                                          |
| `POST`   | `/external-systems`                                  | Owner, Admin        | Create system (returns one-time generated secrets)                                 |
| `PATCH`  | `/external-systems/:systemId`                        | Owner, Admin        | Update system metadata, execution mode, URL/domains, or status (`expectedVersion`) |
| `POST`   | `/external-systems/:systemId/rotate-secrets`         | Owner, Admin        | Rotate `serviceApiKey`, `jwtSigningSecret`, and/or `signingSecret` (returned once) |
| `POST`   | `/external-systems/:systemId/test-handshake`         | Owner, Admin        | Send signed verification ping and return pass/fail + latency                       |
| `GET`    | `/external-systems/:systemId/actions`                | Owner, Admin, Agent | List actions (Agents receive enabled actions only)                                 |
| `POST`   | `/external-systems/:systemId/actions`                | Owner, Admin        | Create an Action Definition manually                                               |
| `PATCH`  | `/external-systems/:systemId/actions/:actionId`      | Owner, Admin        | Update an Action Definition (`expectedVersion`)                                    |
| `DELETE` | `/external-systems/:systemId/actions/:actionId`      | Owner, Admin        | Delete an Action Definition                                                        |
| `POST`   | `/external-systems/:systemId/actions/import-openapi` | Owner, Admin        | Import OpenAPI 3.0/3.1 JSON or YAML (all created actions start `isEnabled: false`) |
