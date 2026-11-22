import {
  ExecutionMode,
  type ExternalSystemDto,
  type ExternalSystemGeneratedSecretsDto,
  type TestSystemHandshakeResultDto,
} from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  AddCircleIcon,
  BoltIcon,
  CheckCircleIcon,
  CopyIcon,
  RestartIcon,
} from '@/components/ui/icons';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { actionStudioApi } from './action-studio-api';
import { MODE_LABELS } from './action-studio-constants';
import { IntegrationGuideCard } from './integration-guide-card';
import { RegisterSystemForm } from './register-system-form';

interface SystemsTabProps {
  workspaceId: string;
  canEdit: boolean;
  systems: ExternalSystemDto[];
  maxSystems?: number | undefined;
  selectedSystem: ExternalSystemDto | null;
  guideSectionId?: string;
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
  maxSystems,
  selectedSystem,
  guideSectionId,
  onSelectSystem,
  onReloadWorkspace,
  onCopy,
  onError,
  onSuccess,
  onOpenActionsTab,
}: SystemsTabProps): ReactElement {
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [busySystemId, setBusySystemId] = useState<string | null>(null);
  const [confirmRotateSystem, setConfirmRotateSystem] = useState<ExternalSystemDto | null>(null);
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
    setBusySystemId(system.id);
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
    } finally {
      setBusySystemId(null);
    }
  };

  const handleTestHandshake = async (system: ExternalSystemDto): Promise<void> => {
    if (!canEdit) {
      return;
    }
    setBusySystemId(system.id);
    setHandshakeResult(null);
    onError(null);
    try {
      setHandshakeResult(await actionStudioApi.testHandshake(workspaceId, system.id));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setBusySystemId(null);
    }
  };

  const handleConfirmRotateSecrets = async (): Promise<void> => {
    if (!canEdit || !confirmRotateSystem) {
      return;
    }
    const target = confirmRotateSystem;
    setBusySystemId(target.id);
    onError(null);
    try {
      const rotated = await actionStudioApi.rotateSecrets(workspaceId, target.id, {
        rotateJwtSigningSecret: true,
        rotateSigningSecret: true,
        rotateServiceApiKey: true,
        expectedVersion: target.version,
      });
      await onReloadWorkspace();
      setRevealedSecrets({ systemName: rotated.system.name, secrets: rotated.generatedSecrets });
      onSuccess(t('copilotSecretsRotated'));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setBusySystemId(null);
      setConfirmRotateSystem(null);
    }
  };

  const isFormVisible = canEdit && (systems.length === 0 || showRegisterForm);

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
                    <span className="truncate">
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
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">
                {isAr ? 'الأنظمة المربوطة' : 'Connected Systems'}
              </h2>
              {maxSystems ? (
                <Badge variant="outline">
                  {String(systems.length)} / {String(maxSystems)}
                </Badge>
              ) : null}
            </div>
            {canEdit ? (
              <Button
                type="button"
                size="sm"
                variant={showRegisterForm ? 'outline' : 'primary'}
                onClick={() => setShowRegisterForm((prev) => !prev)}
              >
                <AddCircleIcon aria-hidden="true" className="size-4" />
                <span>
                  {showRegisterForm
                    ? isAr
                      ? 'إغلاق النموذج'
                      : 'Close form'
                    : isAr
                      ? 'إضافة نظام CRM جديد'
                      : 'Add CRM System'}
                </span>
              </Button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {systems.map((sys) => {
              const isSelected = selectedSystem?.id === sys.id;
              const isBusy = busySystemId === sys.id;
              return (
                <Card
                  key={sys.id}
                  className={
                    isSelected
                      ? 'space-y-3 border-primary bg-primary/[0.02] p-5 ring-1 ring-primary/30'
                      : 'space-y-3 p-5'
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="flex items-center gap-1.5 text-base font-semibold text-foreground">
                        {isSelected ? (
                          <CheckCircleIcon
                            aria-hidden="true"
                            className="size-4 shrink-0 text-primary"
                          />
                        ) : null}
                        <span className="truncate">{sys.name}</span>
                      </h3>
                      <p dir="ltr" className="truncate text-xs text-muted-foreground">
                        {sys.baseUrl}
                      </p>
                    </div>
                    <Badge variant="outline">{sys.environment}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="success">{MODE_LABELS[sys.executionMode][locale]}</Badge>
                    {canEdit && sys.executionMode !== ExecutionMode.BrowserProxy ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => void handleUpgradeMode(sys, ExecutionMode.BrowserProxy)}
                      >
                        {isAr ? 'التحويل للمستوى ١ (بدون كود)' : 'Switch to Level 1 (Zero Code)'}
                      </Button>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-sm bg-muted/50 px-3 py-2 text-xs">
                    <span dir="ltr" className="truncate font-mono">
                      {sys.publicKey}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={isAr ? 'نسخ المفتاح العام' : 'Copy public key'}
                      onClick={() => void onCopy(sys.publicKey)}
                    >
                      <CopyIcon aria-hidden="true" className="size-3.5" />
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={isSelected ? 'primary' : 'outline'}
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
                          disabled={isBusy}
                          onClick={() => void handleTestHandshake(sys)}
                        >
                          {isBusy ? (
                            <Spinner />
                          ) : (
                            <BoltIcon aria-hidden="true" className="size-3.5" />
                          )}
                          <span>{t('copilotTestHandshake')}</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => setConfirmRotateSystem(sys)}
                        >
                          <RestartIcon aria-hidden="true" className="size-3.5" />
                          <span>{t('copilotRotateSecrets')}</span>
                        </Button>
                      </>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      ) : null}

      {isFormVisible ? (
        <RegisterSystemForm
          workspaceId={workspaceId}
          onCreated={async (systemId, revealed) => {
            await onReloadWorkspace();
            onSelectSystem(systemId);
            setShowRegisterForm(false);
            if (revealed) {
              setRevealedSecrets(revealed);
            }
          }}
          onError={onError}
          onSuccess={onSuccess}
          onCancel={systems.length > 0 ? () => setShowRegisterForm(false) : undefined}
        />
      ) : null}

      {selectedSystem ? (
        <div id={guideSectionId}>
          <IntegrationGuideCard
            system={selectedSystem}
            canEdit={canEdit}
            onCopy={onCopy}
            onTestHandshake={handleTestHandshake}
            onUpgradeMode={handleUpgradeMode}
            onOpenActionsTab={onOpenActionsTab}
          />
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmRotateSystem !== null}
        title={isAr ? 'تدوير المفاتيح السرية للنظام؟' : 'Rotate system secrets?'}
        description={
          isAr
            ? 'سيتم توليد مفاتيح جديدة وإبطال المفاتيح القديمة فوراً. ستحتاج لتحديث متغيرات البيئة في نظام الـ CRM.'
            : 'New secrets will be generated and old secrets invalidated immediately. Update your CRM environment variables right after.'
        }
        confirmLabel={t('copilotRotateSecrets')}
        cancelLabel={t('aiCancel')}
        busy={busySystemId !== null}
        onConfirm={() => void handleConfirmRotateSecrets()}
        onCancel={() => setConfirmRotateSystem(null)}
      />
    </div>
  );
}
