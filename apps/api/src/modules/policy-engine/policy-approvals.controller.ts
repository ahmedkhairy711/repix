import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiParam, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { TenantRole } from '@repix/contracts';
import type {
  ActionPolicyRuleDto,
  ApprovalRequestDto,
  AuthUserDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import type { Request } from 'express';
import {
  CurrentUser,
  CurrentWorkspace,
  extractRequestCorrelationId,
} from '../../common/decorators/auth.decorators.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { WorkspaceMembershipGuard } from '../../common/guards/workspace-membership.guard.js';
import { WorkspaceRoleGuard } from '../../common/guards/workspace-role.guard.js';
import { ApprovalsService } from './approvals.service.js';
import {
  CreateActionPolicyRuleDto,
  DecideApprovalDto,
  ListApprovalsQueryDto,
} from './dto/policy-approvals.dto.js';
import { PolicyRulesService } from './policy-rules.service.js';

const MANAGERS = [TenantRole.Owner, TenantRole.Admin] as const;

@ApiTags('Policy & Approvals')
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', format: 'uuid' })
@UseGuards(SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard)
@Controller('workspaces/:workspaceId')
export class PolicyApprovalsController {
  constructor(
    private readonly policyRulesService: PolicyRulesService,
    private readonly approvalsService: ApprovalsService,
  ) {}

  @Get('actions/:actionId/policy-rules')
  @Roles(...MANAGERS)
  @ApiOperation({ summary: 'List deterministic policy rules for an Action Definition' })
  listPolicyRules(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Param('actionId', ParseUUIDPipe) actionId: string,
  ): Promise<ActionPolicyRuleDto[]> {
    return this.policyRulesService.listForAction(workspace.id, actionId);
  }

  @Post('actions/:actionId/policy-rules')
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Create a conditional escalation or guardrail policy rule' })
  createPolicyRule(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('actionId', ParseUUIDPipe) actionId: string,
    @Body() dto: CreateActionPolicyRuleDto,
    @Req() req: Request,
  ): Promise<ActionPolicyRuleDto> {
    return this.policyRulesService.create(
      workspace.id,
      actionId,
      user.id,
      dto,
      extractRequestCorrelationId(req),
    );
  }

  @Delete('actions/:actionId/policy-rules/:ruleId')
  @HttpCode(204)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Delete an Action Policy Rule' })
  deletePolicyRule(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('actionId', ParseUUIDPipe) actionId: string,
    @Param('ruleId', ParseUUIDPipe) ruleId: string,
    @Req() req: Request,
  ): Promise<void> {
    return this.policyRulesService.remove(
      workspace.id,
      actionId,
      ruleId,
      user.id,
      extractRequestCorrelationId(req),
    );
  }

  @Get('approvals')
  @Roles(...MANAGERS)
  @ApiOperation({ summary: 'List Tier 2 approval requests for the workspace' })
  listApprovals(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Query() query: ListApprovalsQueryDto,
  ): Promise<ApprovalRequestDto[]> {
    return this.approvalsService.listForWorkspace(workspace.id, query.status);
  }

  @Post('approvals/:approvalId/decide')
  @HttpCode(200)
  @Roles(...MANAGERS)
  @ApiSecurity('csrf-header')
  @ApiOperation({
    summary: 'Approve or reject a pending Tier 2 approval request from Repix Dashboard',
  })
  decideApproval(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('approvalId', ParseUUIDPipe) approvalId: string,
    @Body() dto: DecideApprovalDto,
    @Req() req: Request,
  ): Promise<ApprovalRequestDto> {
    return this.approvalsService.decide(
      workspace.id,
      approvalId,
      { kind: 'workspace_admin', workspaceUserId: user.id },
      dto,
      extractRequestCorrelationId(req),
    );
  }
}
