import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../config/env.validation.js';

export const GOOGLE_OAUTH_CLIENT = Symbol('GOOGLE_OAUTH_CLIENT');

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';
const OAUTH_HTTP_TIMEOUT_MS = 10_000;

export interface GoogleAuthorizationUrlParams {
  state: string;
  codeChallenge: string;
}

export interface GoogleExchangeCodeParams {
  code: string;
  codeVerifier: string;
}

export interface GoogleVerifiedIdentity {
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  avatarUrl: string | null;
}

export interface GoogleOAuthClient {
  isConfigured(): boolean;
  buildAuthorizationUrl(params: GoogleAuthorizationUrlParams): string;
  exchangeCodeForIdentity(params: GoogleExchangeCodeParams): Promise<GoogleVerifiedIdentity>;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function fallbackDisplayNameFromEmail(email: string): string {
  const localPart = email.split('@')[0]?.trim() ?? 'Repix User';
  return localPart.length >= 2 ? localPart.slice(0, 120) : 'Repix User';
}

@Injectable()
export class HttpGoogleOAuthClient implements GoogleOAuthClient {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly callbackUrl: string;

  constructor(configService: ConfigService<Env, true>) {
    this.clientId = configService.get('GOOGLE_CLIENT_ID', { infer: true });
    this.clientSecret = configService.get('GOOGLE_CLIENT_SECRET', { infer: true });
    this.callbackUrl = configService.get('GOOGLE_CALLBACK_URL', { infer: true });
  }

  isConfigured(): boolean {
    return this.clientId.length > 0 && this.clientSecret.length > 0;
  }

  buildAuthorizationUrl(params: GoogleAuthorizationUrlParams): string {
    const url = new URL(GOOGLE_AUTH_ENDPOINT);
    url.searchParams.set('client_id', this.clientId);
    url.searchParams.set('redirect_uri', this.callbackUrl);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', params.state);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    url.searchParams.set('prompt', 'select_account');
    return url.toString();
  }

  async exchangeCodeForIdentity(params: GoogleExchangeCodeParams): Promise<GoogleVerifiedIdentity> {
    const tokenBody = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      code: params.code,
      code_verifier: params.codeVerifier,
      grant_type: 'authorization_code',
      redirect_uri: this.callbackUrl,
    });

    const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: tokenBody.toString(),
      signal: AbortSignal.timeout(OAUTH_HTTP_TIMEOUT_MS),
    });

    if (!tokenRes.ok) {
      throw new Error(`Google token exchange failed with HTTP ${String(tokenRes.status)}`);
    }

    const tokenJson: unknown = await tokenRes.json();
    const accessToken =
      isObjectRecord(tokenJson) && typeof tokenJson.access_token === 'string'
        ? tokenJson.access_token
        : '';

    if (accessToken.length === 0) {
      throw new Error('Google token response did not include an access_token');
    }

    const userInfoRes = await fetch(GOOGLE_USERINFO_ENDPOINT, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(OAUTH_HTTP_TIMEOUT_MS),
    });

    if (!userInfoRes.ok) {
      throw new Error(`Google userinfo request failed with HTTP ${String(userInfoRes.status)}`);
    }

    const profile: unknown = await userInfoRes.json();
    if (!isObjectRecord(profile)) {
      throw new Error('Google userinfo response is not a JSON object');
    }

    const sub = typeof profile.sub === 'string' ? profile.sub.trim() : '';
    const email = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
    const emailVerified = profile.email_verified === true;
    const rawName = typeof profile.name === 'string' ? profile.name.trim() : '';
    const rawPicture = typeof profile.picture === 'string' ? profile.picture.trim() : '';

    if (sub.length === 0 || email.length === 0) {
      throw new Error('Google userinfo response missing sub or email');
    }

    return {
      providerAccountId: sub,
      email,
      emailVerified,
      fullName: rawName.length >= 2 ? rawName.slice(0, 120) : fallbackDisplayNameFromEmail(email),
      avatarUrl: rawPicture.startsWith('https://') && rawPicture.length <= 2048 ? rawPicture : null,
    };
  }
}
