import type {
  ExecutionMode,
  ExternalSystemDto,
  ExternalSystemGeneratedSecretsDto,
  TestSystemHandshakeResultDto,
} from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { BoltIcon, CopyIcon, RestartIcon } from '@/components/ui/icons';
import { useLocale } from '@/lib/i18n/locale-provider';
import { actionStudioApi } from './action-studio-api';
import { MODE_LABELS } from './action-studio-constants';
import { IntegrationGuideCard } from './integration-guide-card';
import { RegisterSystemForm } from './register-system-form';

interface SystemsTabProps {
  workspaceId: string;
  canEdit: boolean;
  systems: ExternalSystemDto[];
  selectedSystem: ExternalSystemDto | null;
  onSelectSystem: (systemId: string) => void;
  onReloadWorkspace: () => Promise<void>;
  onCopy: (value: string) => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
  onOpenActionsTab?: () => void;
}

export function SystemsTab({
  workspaceId,
  canEdit,
  systems,
  selectedSystem,
  onSelectSystem,
  onReloadWorkspace,
  onCopy,
  onError,
  onSuccess,
  onOpenActionsTab,
}: SystemsTabProps): ReactElement {
  const { t, locale } = useLocale();
  const [revealedSecrets, setRevealedSecrets] = useState<{
    systemName: string;
    secrets: ExternalSystemGeneratedSecretsDto;
  } | null>(null);
  const [handshakeResult, setHandshakeResult] = useState<TestSystemHandshakeResultDto | null>(null);

  const handleUpgradeMode = async (
    system: ExternalSystemDto,
    nextMode: ExecutionMode,
  ): Promise<void> => {
    if (!canEdit || system.executionMode === nextMode) {
      return;
    }
    onError(null);
    try {
      await actionStudioApi.updateSystem(workspaceId, system.id, {
        executionMode: nextMode,
        expectedVersion: system.version,
      });
      await onReloadWorkspace();
      onSuccess(t('copilotModeUpdated'));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    }
  };

  const handleTestHandshake = async (system: ExternalSystemDto): Promise<void> => {
    if (!canEdit) {
      return;
    }
    setHandshakeResult(null);
    onError(null);
    try {
      setHandshakeResult(await actionStudioApi.testHandshake(workspaceId, system.id));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    }
  };

  const handleRotateSecrets = async (system: ExternalSystemDto): Promise<void> => {
    if (!canEdit) {
      return;
    }
    onError(null);
    try {
      const rotated = await actionStudioApi.rotateSecrets(workspaceId, system.id, {
        rotateJwtSigningSecret: true,
        rotateSigningSecret: true,
        rotateServiceApiKey: true,
        expectedVersion: system.version,
      });
      await onReloadWorkspace();
      setRevealedSecrets({ systemName: rotated.system.name, secrets: rotated.generatedSecrets });
      onSuccess(t('copilotSecretsRotated'));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    }
  };

  return (
    <div className="space-y-6">
      {revealedSecrets ? (
        <Alert variant="info">
          <div className="space-y-2">
            <p className="font-semibold">
              {t('copilotOneTimeSecretsTitle').replace('{name}', revealedSecrets.systemName)}
            </p>
            <div className="space-y-1.5 font-mono text-xs" dir="ltr">
              {(
                [
                  ['REPIX_JWT_SECRET', revealedSecrets.secrets.jwtSigningSecret],
                  ['REPIX_SIGNING_SECRET', revealedSecrets.secrets.signingSecret],
                  ['REPIX_SERVICE_API_KEY', revealedSecrets.secrets.serviceApiKey],
                ] satisfies Array<[string, string | undefined]>
              )
                .filter(
                  (pair): pair is [string, string] =>
                    typeof pair[1] === 'string' && pair[1].length > 0,
                )
                .map(([envKey, val]) => (
                  <div key={envKey} className="flex items-center justify-between gap-2">
                    <span>
                      {envKey}={val}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void onCopy(val)}
                    >
                      <CopyIcon aria-hidden="true" className="size-3.5" />
                    </Button>
                  </div>
                ))}
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setRevealedSecrets(null)}
            >
              {t('copilotDismissSecrets')}
            </Button>
          </div>
        </Alert>
      ) : null}

      {handshakeResult ? (
        <Alert variant={handshakeResult.ok ? 'success' : 'error'}>
          {handshakeResult.message} ({String(handshakeResult.latencyMs)}ms)
        </Alert>
      ) : null}

      {systems.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {systems.map((sys) => (
            <Card
              key={sys.id}
              className={
                selectedSystem?.id === sys.id ? 'space-y-3 border-primary p-5' : 'space-y-3 p-5'
              }
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-foreground">{sys.name}</h2>
                  <p dir="ltr" className="text-xs text-muted-foreground">
                    {sys.baseUrl}
                  </p>
                </div>
                <Badge variant="outline">{sys.environment}</Badge>
              </div>
              <Badge variant="success">{MODE_LABELS[sys.executionMode][locale]}</Badge>
              <div className="flex items-center justify-between gap-2 rounded-sm bg-muted/50 px-3 py-2 text-xs">
                <span dir="ltr" className="truncate font-mono">
                  {sys.publicKey}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void onCopy(sys.publicKey)}
                >
                  <CopyIcon aria-hidden="true" className="size-3.5" />
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant={selectedSystem?.id === sys.id ? 'primary' : 'outline'}
                  onClick={() => onSelectSystem(sys.id)}
                >
                  {t('copilotSelectSystem')}
                </Button>
                {canEdit ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleTestHandshake(sys)}
                    >
                      <BoltIcon aria-hidden="true" className="size-3.5" />
                      <span>{t('copilotTestHandshake')}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleRotateSecrets(sys)}
                    >
                      <RestartIcon aria-hidden="true" className="size-3.5" />
                      <span>{t('copilotRotateSecrets')}</span>
                    </Button>
                  </>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {selectedSystem ? (
        <IntegrationGuideCard
          system={selectedSystem}
          canEdit={canEdit}
          onCopy={onCopy}
          onTestHandshake={handleTestHandshake}
          onUpgradeMode={handleUpgradeMode}
          onOpenActionsTab={onOpenActionsTab}
        />
      ) : null}

      {canEdit ? (
        <RegisterSystemForm
          workspaceId={workspaceId}
          onCreated={async (systemId, revealed) => {
            await onReloadWorkspace();
            onSelectSystem(systemId);
            if (revealed) {
              setRevealedSecrets(revealed);
            }
          }}
          onError={onError}
          onSuccess={onSuccess}
        />
      ) : null}
    </div>
  );
}
