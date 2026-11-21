import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { ApprovalRequestDto, CopilotSseEvent } from '@repix/contracts';
import type { Response } from 'express';
import { SkipCsrf } from '../../common/decorators/skip-csrf.decorator.js';
import { CopilotOrchestratorService } from './copilot-orchestrator.service.js';
import {
  ConfirmActionExecutionDto,
  StartCopilotRunDto,
  SubmitLocalFetchResultDto,
  WidgetApprovalsAuthDto,
  WidgetDecideApprovalDto,
} from './dto/copilot.dto.js';

/**
 * Embedded Copilot Runtime API (`017-copilot-runtime-sse`).
 * Authenticated via registered `publicKey` + Host JWT (Level 3) / User Token (Level 2) / Browser Proxy (Level 1),
 * so cookie CSRF is skipped and endpoints are rate-limited.
 */
@ApiTags('Copilot Runtime')
@SkipCsrf()
@Controller('copilot')
export class CopilotController {
  constructor(private readonly orchestrator: CopilotOrchestratorService) {}

  @Post('runs/stream')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({ summary: 'Run bounded Copilot planning loop and stream typed SSE events' })
  async streamRun(
    @Body() dto: StartCopilotRunDto,
    @Res() res: Response,
    @Headers('origin') requestOrigin?: string,
  ): Promise<void> {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    try {
      for await (const event of this.orchestrator.streamRun(dto, requestOrigin)) {
        res.write(`event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Copilot stream error';
      res.write(`event: run.error\ndata: ${JSON.stringify({ code: 'STREAM_ERROR', message })}\n\n`);
    } finally {
      res.end();
    }
  }

  @Post('executions/:executionId/confirm')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({
    summary: 'Confirm and execute a proposed Tier 1 action (re-evaluates policy on inline edits)',
  })
  confirmExecution(
    @Param('executionId', ParseUUIDPipe) executionId: string,
    @Body() dto: ConfirmActionExecutionDto,
    @Headers('origin') requestOrigin?: string,
  ): Promise<CopilotSseEvent> {
    return this.orchestrator.confirmExecution(executionId, dto, requestOrigin);
  }

  @Post('executions/:executionId/local-result')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @ApiOperation({ summary: 'Submit redacted local browser fetch result for Level 1 browser_proxy' })
  submitLocalResult(
    @Param('executionId', ParseUUIDPipe) executionId: string,
    @Body() dto: SubmitLocalFetchResultDto,
    @Headers('origin') requestOrigin?: string,
  ): Promise<CopilotSseEvent> {
    return this.orchestrator.submitLocalFetchResult(executionId, dto, requestOrigin);
  }

  @Post('approvals/pending')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @ApiOperation({
    summary: 'List pending Tier 2 approvals for an external CRM manager inside Widget',
  })
  listPendingApprovals(
    @Body() dto: WidgetApprovalsAuthDto,
    @Headers('origin') requestOrigin?: string,
  ): Promise<ApprovalRequestDto[]> {
    return this.orchestrator.listWidgetPendingApprovals(dto, requestOrigin);
  }

  @Post('approvals/:approvalId/decide')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({
    summary: 'Approve or reject a Tier 2 request from inside Embedded Widget (executes on approve)',
  })
  decideApproval(
    @Param('approvalId', ParseUUIDPipe) approvalId: string,
    @Body() dto: WidgetDecideApprovalDto,
    @Headers('origin') requestOrigin?: string,
  ): Promise<{ approval: ApprovalRequestDto; executionEvent: CopilotSseEvent | null }> {
    return this.orchestrator.decideWidgetApproval(approvalId, dto, requestOrigin);
  }
}
