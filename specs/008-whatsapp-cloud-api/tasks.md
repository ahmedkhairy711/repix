# Tasks: WhatsApp Cloud API Provider & POC

**Input**: Design documents from `/specs/008-whatsapp-cloud-api/`

**Tests**: Required by Constitution VIII.

## Phase 1: Setup

- [x] T001 Add `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, and `META_GRAPH_API_VERSION` to `apps/api/src/config/env.validation.ts`, its spec, and `apps/api/.env.example`
- [x] T002 Add `contactDisplayName` to the normalized message event and the fake provider

## Phase 2: User Stories 1-3

- [x] T003 [US1] Implement signature, subscription, and parsing in `apps/api/src/modules/channels/providers/whatsapp/whatsapp.provider.ts`
- [x] T004 [US2] Implement sending with retry classification
- [x] T005 [US3] Implement statuses and health checks
- [x] T006 Run the contract suite and unit tests in `whatsapp.provider.spec.ts`
- [x] T007 Register the provider in `apps/api/src/modules/channels/channels.module.ts`

## Phase 3: POC

- [x] T008 Add `apps/api/src/scripts/whatsapp-poc.ts`
- [x] T009 Live inbound message processed for the connected workspace
- [x] T010 Live reply received by the tester
