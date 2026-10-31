import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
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
import { Throttle } from '@nestjs/throttler';
import type {
  AuthUserDto,
  PendingUserInvitationListResponseDto,
  SessionStateDto,
} from '@repix/contracts';
import type { Request } from 'express';
import {
  CurrentSession,
  CurrentUser,
  extractRequestCorrelationId,
} from '../../common/decorators/auth.decorators.js';
import type { AuthenticatedSessionContext } from '../../common/decorators/auth.decorators.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { AcceptInvitationDto } from './dto/memberships.dto.js';
import { MembershipsService } from './memberships.service.js';

@ApiTags('Workspace Invitations')
@ApiCookieAuth()
@UseGuards(SessionAuthGuard)
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly membershipsService: MembershipsService) {}

  @Get('mine')
  @ApiOperation({
    summary: 'List pending workspace invitations matching the signed-in Google email',
  })
  @ApiResponse({ status: 200, description: 'Pending invitations for current user' })
  async listMine(@CurrentUser() user: AuthUserDto): Promise<PendingUserInvitationListResponseDto> {
    return this.membershipsService.listMyPendingInvitations(user);
  }

  @Post('accept')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Accept a workspace invitation using its one-time token' })
  @ApiResponse({ status: 200, description: 'Invitation accepted and workspace activated' })
  @ApiResponse({ status: 403, description: 'Authenticated email does not match invited email' })
  @ApiResponse({ status: 404, description: 'Invitation token not found' })
  @ApiResponse({ status: 410, description: 'Invitation expired, revoked, or already accepted' })
  async acceptByToken(
    @CurrentSession() session: AuthenticatedSessionContext,
    @Body() dto: AcceptInvitationDto,
    @Req() req: Request,
  ): Promise<SessionStateDto> {
    return this.membershipsService.acceptInvitationByToken(
      session,
      dto.token,
      extractRequestCorrelationId(req),
    );
  }

  @Post(':invitationId/accept')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiSecurity('csrf-header')
  @ApiParam({ name: 'invitationId', format: 'uuid' })
  @ApiOperation({
    summary: 'Accept a pending invitation matching the signed-in Google email by ID',
  })
  @ApiResponse({ status: 200, description: 'Invitation accepted and workspace activated' })
  async acceptById(
    @CurrentSession() session: AuthenticatedSessionContext,
    @Param('invitationId', new ParseUUIDPipe()) invitationId: string,
    @Req() req: Request,
  ): Promise<SessionStateDto> {
    return this.membershipsService.acceptInvitationById(
      session,
      invitationId,
      extractRequestCorrelationId(req),
    );
  }
}
