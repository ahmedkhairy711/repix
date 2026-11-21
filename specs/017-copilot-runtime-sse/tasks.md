# Tasks: Copilot Runtime & SSE (`017-copilot-runtime-sse`)

- [x] T001 Add `packages/contracts/src/copilot.ts`, export in `index.ts`, add Prisma models (`CopilotSession`, `CopilotRun`, `ActionExecution`) and migration `20261120170000_add_copilot_runtime`
- [x] T002 Implement `copilot-identity.service.ts` (+ `.spec.ts`) supporting Level 1 (`browser_proxy`), Level 2 (`user_token_passthrough`), and Level 3 (`server_act_as` HS256 Host JWT via `jose`)
- [x] T003 Implement `copilot-orchestrator.service.ts` (+ `.spec.ts`) with bounded 5-step planner loop, pre-LLM RBAC + server-bound schema stripping, Tier 0/1/2 routing, inline-edit policy re-evaluation, Level 1 local-fetch callback resumption, and widget manager approval execution
- [x] T004 Implement `dto/copilot.dto.ts`, `copilot.controller.ts` (SSE streaming + JSON endpoints + widget approvals), `copilot.module.ts`, register in `app.module.ts`, and verify full CI checks
