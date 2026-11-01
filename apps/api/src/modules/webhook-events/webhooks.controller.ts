import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Logger,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AuthErrorCode, ChannelProviderKind } from '@repix/contracts';
import type { Request } from 'express';
import { SkipCsrf } from '../../common/decorators/skip-csrf.decorator.js';
import { ChannelProviderRegistry } from '../channels/channel-provider.registry.js';
import type { ChannelProvider } from '../channels/contracts/channel-provider.js';
import { WebhookEventsService } from './webhook-events.service.js';

function parseKind(value: string): ChannelProviderKind | null {
  switch (value) {
    case ChannelProviderKind.WhatsApp:
    case ChannelProviderKind.Messenger:
      return value;
    default:
      return null;
  }
}

/** Public: callers are providers, authenticated by signature rather than session. */
@ApiExcludeController()
@SkipCsrf()
@SkipThrottle()
@Controller('webhooks/:provider')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(
    private readonly registry: ChannelProviderRegistry,
    private readonly service: WebhookEventsService,
  ) {}

  @Get()
  @Header('Content-Type', 'text/plain')
  verifySubscription(
    @Param('provider') rawKind: string,
    @Query() query: Record<string, unknown>,
  ): string {
    const response = this.resolve(rawKind).verifySubscription(query);
    if (response === null) {
      throw new ForbiddenException({
        code: AuthErrorCode.WebhookSubscriptionRejected,
        message: 'Subscription check refused.',
      });
    }
    return response;
  }

  @Post()
  @HttpCode(200)
  async receive(
    @Param('provider') rawKind: string,
    @Req() req: RawBodyRequest<Request>,
  ): Promise<{ received: true }> {
    const provider = this.resolve(rawKind);
    const rawBody = req.rawBody ?? Buffer.alloc(0);

    if (!provider.verifyWebhook({ rawBody, headers: req.headers })) {
      this.logger.warn(`Rejected a ${provider.kind} webhook with an invalid signature`);
      throw new UnauthorizedException({
        code: AuthErrorCode.WebhookSignatureInvalid,
        message: 'Invalid webhook signature.',
      });
    }

    const payload: unknown = req.body;
    await this.service.ingest(provider.kind, rawBody, payload);
    return { received: true };
  }

  private resolve(rawKind: string): ChannelProvider {
    const kind = parseKind(rawKind);
    const provider = kind && this.registry.find(kind);
    if (!provider) {
      throw new NotFoundException({
        code: AuthErrorCode.WebhookProviderNotFound,
        message: 'Unknown webhook provider.',
      });
    }
    return provider;
  }
}
