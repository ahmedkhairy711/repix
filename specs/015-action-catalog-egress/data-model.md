# Data Model: Action Catalog & Safe Egress (`015-action-catalog-egress`)

## Enums

```prisma
enum ExternalSystemEnvironment {
  staging
  production

  @@map("external_system_environment")
}

enum ExecutionMode {
  browser_proxy
  user_token_passthrough
  server_act_as

  @@map("execution_mode")
}

enum ExternalSystemStatus {
  active
  disabled

  @@map("external_system_status")
}

enum ActionHttpMethod {
  GET
  POST
  PUT
  PATCH
  DELETE

  @@map("action_http_method")
}

enum ActionRiskTier {
  tier_0_read
  tier_1_write_low
  tier_2_write_high
  tier_3_blocked

  @@map("action_risk_tier")
}
```

## Entities

### 1. `ExternalSystem` (`external_systems`)

- `id` (`UUID`, PK)
- `tenantId` (`UUID`, FK → `tenants(id)` CASCADE)
- `name` (`VarChar(120)`)
- `environment` (`ExternalSystemEnvironment`)
- `executionMode` (`ExecutionMode`, default `browser_proxy`)
- `baseUrl` (`VarChar(2048)`)
- `allowedDomains` (`String[]`)
- `identityEndpoint` (`VarChar(512)?`, used in `user_token_passthrough` e.g. `/api/me`)
- `handshakeEndpoint` (`VarChar(512)?`, optional ping path for `server_act_as` handshake test)
- `publicKey` (`VarChar(80)`, `@unique`, e.g. `pk_stg_...` / `pk_live_...`)
- `encryptedServiceApiKey` (`Text?`, `SecretBox` AAD = `tenant:<tenantId>:external-system:<systemId>`)
- `encryptedJwtSigningSecret` (`Text?`, `SecretBox` AAD = `tenant:<tenantId>:external-system:<systemId>`)
- `encryptedSigningSecret` (`Text?`, `SecretBox` AAD = `tenant:<tenantId>:external-system:<systemId>`)
- `status` (`ExternalSystemStatus`, default `active`)
- `version` (`Int`, default `1`)
- `updatedByUserId` (`UUID?`, FK → `users(id)` SET NULL)
- `createdAt`, `updatedAt` (`Timestamptz(6)`)
- Indexes: `@@index([tenantId, status])`

### 2. `ActionDefinition` (`action_definitions`)

- `id` (`UUID`, PK)
- `tenantId` (`UUID`, FK → `tenants(id)` CASCADE)
- `systemId` (`UUID`, FK → `external_systems(id)` CASCADE)
- `slug` (`VarChar(80)`, kebab/snake identifier unique per `(tenantId, systemId)`)
- `displayNameAr` (`VarChar(120)`)
- `displayNameEn` (`VarChar(120)`)
- `description` (`VarChar(1000)`)
- `httpMethod` (`ActionHttpMethod`)
- `pathTemplate` (`VarChar(512)`, e.g. `/api/repix/customers/{customer_id}`)
- `inputSchemaJson` (`JsonB`)
- `requestMappingJson` (`JsonB?`)
- `responseRootPath` (`VarChar(200)?`)
- `errorMessagePath` (`VarChar(200)?`)
- `serverBoundParamsJson` (`JsonB?`)
- `lookupBindingsJson` (`JsonB?`)
- `outputAllowlist` (`String[]`, default `[]`)
- `riskTier` (`ActionRiskTier`, default `tier_1_write_low`)
- `requiredRoles` (`String[]`, default `[]`)
- `requiredPermissions` (`String[]`, default `[]`)
- `isEnabled` (`Boolean`, default `false`)
- `version` (`Int`, default `1`)
- `updatedByUserId` (`UUID?`, FK → `users(id)` SET NULL)
- `createdAt`, `updatedAt` (`Timestamptz(6)`)
- Constraints/Indexes: `@@unique([tenantId, systemId, slug])`, `@@index([tenantId, systemId, isEnabled])`

## New Audit Actions

- `external_system.created`, `external_system.updated`, `external_system.secrets_rotated`, `external_system.handshake_tested`
- `action_definition.created`, `action_definition.updated`, `action_definition.deleted`, `action_definition.openapi_imported`
