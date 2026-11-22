import {
  AiManagedProfileId,
  AiModelTier,
  type AiManagedProfileDto,
  type AiProviderId,
} from '@repix/contracts';
import type { ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { BoltIcon, CheckCircleIcon } from '@/components/ui/icons';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';

interface ManagedProfileSelectorProps {
  profiles: readonly AiManagedProfileDto[];
  selectedProvider: AiProviderId;
  selectedModel: string;
  onSelect: (profile: AiManagedProfileDto) => void;
}

const PROFILE_COPY: Record<AiManagedProfileId, { title: MessageKey; desc: MessageKey }> = {
  [AiManagedProfileId.FreeFast]: {
    title: 'aiProfileFreeFastTitle',
    desc: 'aiProfileFreeFastDesc',
  },
  [AiManagedProfileId.FreeUltraFast]: {
    title: 'aiProfileFreeUltraFastTitle',
    desc: 'aiProfileFreeUltraFastDesc',
  },
  [AiManagedProfileId.ProBalanced]: {
    title: 'aiProfileProBalancedTitle',
    desc: 'aiProfileProBalancedDesc',
  },
  [AiManagedProfileId.ProReasoning]: {
    title: 'aiProfileProReasoningTitle',
    desc: 'aiProfileProReasoningDesc',
  },
};

function tierBadgeVariant(tier: AiModelTier): 'success' | 'outline' | 'warning' {
  switch (tier) {
    case AiModelTier.Free:
      return 'success';
    case AiModelTier.Standard:
      return 'outline';
    case AiModelTier.Pro:
      return 'warning';
    default: {
      const exhaustive: never = tier;
      throw new Error(`Unsupported tier: ${String(exhaustive)}`);
    }
  }
}

function tierBadgeKey(tier: AiModelTier): MessageKey {
  switch (tier) {
    case AiModelTier.Free:
      return 'aiTierFreeBadge';
    case AiModelTier.Standard:
      return 'aiTierGrowthBadge';
    case AiModelTier.Pro:
      return 'aiTierBusinessBadge';
    default: {
      const exhaustive: never = tier;
      throw new Error(`Unsupported tier: ${String(exhaustive)}`);
    }
  }
}

export function ManagedProfileSelector({
  profiles,
  selectedProvider,
  selectedModel,
  onSelect,
}: ManagedProfileSelectorProps): ReactElement {
  const { t } = useLocale();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground">{t('aiManagedProfilesLabel')}</span>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <BoltIcon aria-hidden="true" className="size-3.5 text-primary" />
          <span>{t('aiManagedAutoFailoverBadge')}</span>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {profiles.map((profile) => {
          const isSelected =
            profile.provider === selectedProvider && profile.model === selectedModel;
          const copy = PROFILE_COPY[profile.id];

          return (
            <button
              key={profile.id}
              type="button"
              disabled={!profile.available}
              aria-pressed={isSelected}
              onClick={() => onSelect(profile)}
              className={`flex flex-col justify-between gap-2 rounded-lg border p-3.5 text-start transition-colors ${
                !profile.available
                  ? 'cursor-not-allowed border-border/60 bg-muted/20 opacity-65'
                  : isSelected
                    ? 'cursor-pointer border-primary bg-primary/5 ring-1 ring-primary'
                    : 'cursor-pointer border-border bg-card hover:border-primary/40 hover:bg-muted/30'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    {isSelected ? (
                      <CheckCircleIcon
                        aria-hidden="true"
                        className="size-4 shrink-0 text-primary"
                      />
                    ) : null}
                    <span>{t(copy.title)}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {profile.recommended && profile.available ? (
                      <Badge variant="primary">{t('aiProfileRecommendedBadge')}</Badge>
                    ) : null}
                    <Badge variant={tierBadgeVariant(profile.tier)}>
                      {t(tierBadgeKey(profile.tier))}
                    </Badge>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{t(copy.desc)}</p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
                <span dir="ltr" className="truncate font-mono">
                  {profile.model}
                </span>
                {!profile.available ? (
                  <span className="shrink-0 font-medium text-foreground/70">
                    {t('aiProfileUnavailableLabel')}
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
