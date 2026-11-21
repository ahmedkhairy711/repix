# Tasks: Production Docker Deployment & Readiness Probes (028)

- [x] T001 Add `DependencyHealthStatus` and `ReadinessResponse` to `packages/contracts/src/http.ts`
- [x] T002 Implement `HealthService` and `GET /api/v1/health/ready` + `enableShutdownHooks()` in `apps/api`
- [x] T003 Add unit and live E2E tests for `/api/v1/health/ready`
- [x] T004 Create `apps/api/Dockerfile`, `apps/web/Dockerfile`, `apps/web/nginx.conf`, `docker-compose.prod.yml`, and `docs/ops/production-deploy.md`
- [x] T005 Verify `pnpm check`, live E2E tests, and real `docker build` for both production images
