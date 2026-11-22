import { Injectable } from '@nestjs/common';
import { AiProviderId } from '@repix/contracts';
import { AiProviderFactoryPort, AiProviderPort } from '../ai-provider.port.js';
import { VercelAiAdapter } from './vercel-ai.adapter.js';

@Injectable()
export class AiProviderFactory implements AiProviderFactoryPort {
  create(provider: AiProviderId, apiKey: string, baseUrl?: string | null): AiProviderPort {
    return new VercelAiAdapter(provider, apiKey, undefined, baseUrl);
  }
}
