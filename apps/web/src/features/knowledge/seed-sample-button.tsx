import { useState, type ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { AddCircleIcon } from '@/components/ui/icons';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { knowledgeApi } from './knowledge-api';

export interface SeedSampleButtonProps {
  workspaceId: string;
  label?: string;
  variant?: 'primary' | 'outline';
  size?: 'sm' | 'md';
  onSeeded?: (createdCount: number, skipped: boolean) => void;
  onError?: (message: string) => void;
}

/**
 * 1-click sample knowledge seeder button shared by `/app/knowledge` empty state
 * and `/app/assistant` ungrounded reply actions so managers can test Repix AI in seconds.
 */
export function SeedSampleButton({
  workspaceId,
  label,
  variant = 'outline',
  size = 'sm',
  onSeeded,
  onError,
}: SeedSampleButtonProps): ReactElement {
  const { t } = useLocale();
  const [seeding, setSeeding] = useState(false);

  const handleSeed = async (): Promise<void> => {
    if (seeding) {
      return;
    }
    setSeeding(true);
    try {
      const result = await knowledgeApi.seedSample(workspaceId);
      onSeeded?.(result.createdCount, result.skipped);
    } catch {
      onError?.(t('seedSampleError'));
    } finally {
      setSeeding(false);
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={seeding}
      onClick={() => void handleSeed()}
    >
      {seeding ? <Spinner /> : <AddCircleIcon aria-hidden="true" className="size-4" />}
      <span>{seeding ? t('seedSampleLoading') : (label ?? t('seedSampleButton'))}</span>
    </Button>
  );
}
