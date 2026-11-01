import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { TenantRole } from '@repix/contracts';
import type {
  AuthUserDto,
  ConversationLeadDto,
  LeadDetailDto,
  LeadListDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import { CurrentUser, CurrentWorkspace } from '../../common/decorators/auth.decorators.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { WorkspaceMembershipGuard } from '../../common/guards/workspace-membership.guard.js';
import { WorkspaceRoleGuard } from '../../common/guards/workspace-role.guard.js';
import {
  AddLeadNoteDto,
  CreateLeadDto,
  ListLeadsQueryDto,
  UpdateLeadDto,
} from './dto/leads.dto.js';
import { LeadsService } from './leads.service.js';

const ALL_ROLES = [TenantRole.Owner, TenantRole.Admin, TenantRole.Agent] as const;

@ApiTags('Leads')
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', format: 'uuid' })
@UseGuards(SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard)
@Controller('workspaces/:workspaceId')
export class LeadsController {
  constructor(private readonly service: LeadsService) {}

  @Get('conversations/:conversationId/lead')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: "Read the conversation's lead, if it has one" })
  getForConversation(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
  ): Promise<ConversationLeadDto> {
    return this.service.getForConversation(workspace.id, conversationId);
  }

  @Post('conversations/:conversationId/lead')
  @HttpCode(200)
  @Roles(...ALL_ROLES)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Create the conversation lead, or return the existing one' })
  @ApiResponse({ status: 404, description: 'Conversation not in this workspace' })
  create(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: CreateLeadDto,
  ): Promise<LeadDetailDto> {
    return this.service.createForConversation(
      workspace.id,
      conversationId,
      user.id,
      dto.interest ?? null,
    );
  }

  @Get('leads')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'List the 100 most recently updated leads' })
  list(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Query() query: ListLeadsQueryDto,
  ): Promise<LeadListDto> {
    return this.service.list(workspace.id, query.status);
  }

  @Get('leads/:leadId')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Read a lead and its history' })
  get(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @Param('leadId', ParseUUIDPipe) leadId: string,
  ): Promise<LeadDetailDto> {
    return this.service.get(workspace.id, leadId);
  }

  @Patch('leads/:leadId')
  @Roles(...ALL_ROLES)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Change status or interest' })
  @ApiResponse({ status: 409, description: 'Stale version' })
  update(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('leadId', ParseUUIDPipe) leadId: string,
    @Body() dto: UpdateLeadDto,
  ): Promise<LeadDetailDto> {
    return this.service.update(workspace.id, leadId, user.id, dto);
  }

  @Post('leads/:leadId/notes')
  @Roles(...ALL_ROLES)
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Add a note to the lead history' })
  addNote(
    @CurrentWorkspace() workspace: WorkspaceSummaryDto,
    @CurrentUser() user: AuthUserDto,
    @Param('leadId', ParseUUIDPipe) leadId: string,
    @Body() dto: AddLeadNoteDto,
  ): Promise<LeadDetailDto> {
    return this.service.addNote(workspace.id, leadId, user.id, dto.body);
  }
}
