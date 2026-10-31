import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type {
  ForgotPasswordResponseDto,
  ResetPasswordResponseDto,
  SessionStateDto,
} from '@repix/contracts';
import type { Request, Response } from 'express';
import {
  CurrentSession,
  extractRequestCorrelationId,
} from '../../common/decorators/auth.decorators.js';
import type { AuthenticatedSessionContext } from '../../common/decorators/auth.decorators.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { AuthService } from './auth.service.js';
import type { RequestClientMeta } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { PasswordResetService } from './password-reset.service.js';
import { SessionsService } from './sessions.service.js';

function buildClientMeta(req: Request): RequestClientMeta {
  const userAgentHeader = req.headers['user-agent'];
  return {
    ipAddress: typeof req.ip === 'string' ? req.ip : null,
    userAgent: typeof userAgentHeader === 'string' ? userAgentHeader : null,
    requestId: extractRequestCorrelationId(req),
  };
}

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordResetService: PasswordResetService,
    private readonly sessionsService: SessionsService,
  ) {}

  @Post('register')
  @HttpCode(201)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Register a new user account and optional initial workspace' })
  @ApiResponse({ status: 201, description: 'Registered and issued repix_session cookie' })
  @ApiResponse({ status: 409, description: 'Email or workspace slug already in use' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionStateDto> {
    const result = await this.authService.register(dto, buildClientMeta(req));
    this.sessionsService.attachSessionCookie(res, result.rawSessionToken);
    return result.state;
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Sign in with email and password' })
  @ApiResponse({ status: 200, description: 'Authenticated and issued repix_session cookie' })
  @ApiResponse({ status: 401, description: 'Non-enumerating INVALID_CREDENTIALS error' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionStateDto> {
    const result = await this.authService.login(dto, buildClientMeta(req));
    this.sessionsService.attachSessionCookie(res, result.rawSessionToken);
    return result.state;
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Revoke current server-side session and clear session cookie' })
  @ApiResponse({ status: 204, description: 'Session revoked' })
  async logout(
    @CurrentSession() session: AuthenticatedSessionContext,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.authService.logout(session, extractRequestCorrelationId(req));
    this.sessionsService.clearSessionCookie(res);
  }

  @Get('me')
  @UseGuards(SessionAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Get current user and verified active workspace state' })
  @ApiResponse({ status: 200, description: 'Current session state' })
  @ApiResponse({ status: 401, description: 'Unauthenticated or revoked session' })
  async me(@CurrentSession() session: AuthenticatedSessionContext): Promise<SessionStateDto> {
    return this.authService.getSessionState(session);
  }

  @Post('forgot-password')
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Request a 60-minute single-use password reset link' })
  @ApiResponse({ status: 202, description: 'Uniform non-enumerating acceptance response' })
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() req: Request,
  ): Promise<ForgotPasswordResponseDto> {
    return this.passwordResetService.requestPasswordReset(
      dto.email,
      extractRequestCorrelationId(req),
    );
  }

  @Post('reset-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiSecurity('csrf-header')
  @ApiOperation({ summary: 'Consume reset token, update password, and revoke all user sessions' })
  @ApiResponse({ status: 200, description: 'Password updated and prior sessions revoked' })
  @ApiResponse({ status: 400, description: 'Invalid, expired, or consumed reset token' })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ResetPasswordResponseDto> {
    const response = await this.passwordResetService.resetPassword(
      dto,
      extractRequestCorrelationId(req),
    );
    this.sessionsService.clearSessionCookie(res);
    return response;
  }
}
