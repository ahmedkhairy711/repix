import { Module } from '@nestjs/common';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { GOOGLE_OAUTH_CLIENT, HttpGoogleOAuthClient } from './google/google-oauth.client.js';

@Module({
  imports: [UsersModule, MembershipsModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    HttpGoogleOAuthClient,
    {
      provide: GOOGLE_OAUTH_CLIENT,
      useExisting: HttpGoogleOAuthClient,
    },
  ],
  exports: [AuthService],
})
export class AuthModule {}
