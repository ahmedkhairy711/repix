import { Controller, Get, HttpCode, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { SessionStateDto } from '@repix/contracts';
import type { CookieOptions, Request, Response } from 'express';
import {
  CurrentSession,
  extractRequestCorrelationId,
  Public,
} from '../../common/decorators/auth.decorators.js';
import type { AuthenticatedSessionContext } from '../../common/decorators/auth.decorators.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { NodeEnv } from '../../config/env.validation.js';
import type { Env } from '../../config/env.validation.js';
import {
  AuthService,
  OAUTH_STATE_COOKIE_NAME,
  OAUTH_STATE_TTL_MS,
  parsePreferredLanguage,
} from './auth.service.js';
import type { RequestClientMeta } from './auth.service.js';
import { SessionsService } from './sessions.service.js';

function isCookieMap(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readOAuthStateCookie(req: Request): string | null {
  const cookies: unknown = req.cookies;
  if (!isCookieMap(cookies)) {
    return null;
  }
  const raw = cookies[OAUTH_STATE_COOKIE_NAME];
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : null;
}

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
  private readonly isProduction: boolean;

  constructor(
    private readonly authService: AuthService,
    private readonly sessionsService: SessionsService,
    configService: ConfigService<Env, true>,
  ) {
    this.isProduction = configService.get('NODE_ENV', { infer: true }) === NodeEnv.Production;
  }

  private oauthStateCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isProduction,
      path: '/api/v1/auth/google',
    };
  }

  @Get('google/start')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiQuery({ name: 'lang', required: false, enum: ['ar', 'en'] })
  @ApiQuery({ name: 'returnTo', required: false, type: String })
  @ApiOperation({ summary: 'Initiate Google OAuth 2.0 + PKCE sign-in redirect' })
  @ApiResponse({ status: 302, description: 'Redirects to Google consent screen or /login?error=' })
  googleStart(
    @Query('lang') lang: string | undefined,
    @Query('returnTo') returnTo: string | undefined,
    @Res() res: Response,
  ): void {
    const preferredLanguage = parsePreferredLanguage(lang);
    const result = this.authService.startGoogleOAuth(preferredLanguage, returnTo);

    if (result.stateCookieValue) {
      res.cookie(OAUTH_STATE_COOKIE_NAME, result.stateCookieValue, {
        ...this.oauthStateCookieOptions(),
        maxAge: OAUTH_STATE_TTL_MS,
      });
    }

    res.redirect(302, result.redirectUrl);
  }

  @Get('google/callback')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Complete Google OAuth 2.0 + PKCE callback and establish session' })
  @ApiResponse({
    status: 302,
    description: 'Issues repix_session cookie and redirects to /app or /onboarding/workspace',
  })
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const signedStateCookie = readOAuthStateCookie(req);
    res.clearCookie(OAUTH_STATE_COOKIE_NAME, this.oauthStateCookieOptions());

    const result = await this.authService.completeGoogleOAuthCallback(
      {
        code,
        state,
        error,
        signedStateCookie,
      },
      buildClientMeta(req),
    );

    if (result.rawSessionToken) {
      this.sessionsService.attachSessionCookie(res, result.rawSessionToken);
    }

    res.redirect(302, result.redirectUrl);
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
}
