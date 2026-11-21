import type { LanguageCode } from '@repix/contracts';
import { aiSettingsAr, aiSettingsEn } from './domains/ai-settings';
import { businessAr, businessEn } from './domains/business';
import { copilotAr, copilotEn } from './domains/copilot';
import { coreAr, coreEn } from './domains/core';
import { inboxChannelsAr, inboxChannelsEn } from './domains/inbox-channels';
import { knowledgeAr, knowledgeEn } from './domains/knowledge';

const enMessages = {
  ...coreEn,
  ...businessEn,
  ...knowledgeEn,
  ...inboxChannelsEn,
  ...aiSettingsEn,
  ...copilotEn,
} as const;

export type MessageKey = keyof typeof enMessages;

const arMessages: Record<MessageKey, string> = {
  ...coreAr,
  ...businessAr,
  ...knowledgeAr,
  ...inboxChannelsAr,
  ...aiSettingsAr,
  ...copilotAr,
};

export const messages: Record<LanguageCode, Record<MessageKey, string>> = {
  en: enMessages,
  ar: arMessages,
};
