# Feature Specification: Production Docker Deployment & Readiness Probes

**Feature Branch**: `feat/knowledge-base` (028-production-docker-deploy)  
**Created**: 2026-11-21  
**Status**: In Progress

## Overview

Repix runs as a split-ready modular monolith (`@repix/api` + `@repix/web` + PostgreSQL 17 + Redis 8). To deploy cleanly to any Docker-capable host or managed container platform, Repix needs:

1. A real readiness endpoint (`GET /api/v1/health/ready`) verifying live PostgreSQL and Redis connectivity alongside graceful SIGTERM shutdown hooks.
2. Reproducible, multi-stage production Dockerfiles for `@repix/api` and `@repix/web` (including the built `copilot-widget.v1.js` embed script).
3. An SSE-safe Nginx configuration that disables response buffering on `/api/` so Copilot and Unified Inbox SSE streams work reliably in production, while keeping `/embed/copilot` embeddable on external host CRMs.
4. A production `docker-compose.prod.yml` with explicit required-secret substitution, automated `prisma migrate deploy` init job, healthchecks, and an operator deployment runbook.

## Functional Requirements

- **FR-001**: Export `DependencyHealthStatus` and `ReadinessResponse` from `@repix/contracts`.
- **FR-002**: Implement `GET /api/v1/health/ready` in `apps/api/src/modules/health/` checking PostgreSQL (`SELECT 1`) and Redis (`PING`) with a 2-second timeout per check; return HTTP `200` when both are `ok` and HTTP `503` when any check fails without leaking credentials or connection URLs.
- **FR-003**: Enable NestJS shutdown hooks (`app.enableShutdownHooks()`) in `apps/api/src/main.ts` for clean SIGTERM draining.
- **FR-004**: Add multi-stage `apps/api/Dockerfile` and `apps/web/Dockerfile` + `apps/web/nginx.conf`, plus `docker-compose.prod.yml` and `docs/ops/production-deploy.md`.
- **FR-005**: Verify unit tests, live PostgreSQL E2E tests (`test/health.e2e-spec.ts`), and real `docker build` for both images.
