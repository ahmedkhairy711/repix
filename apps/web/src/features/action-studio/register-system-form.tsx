import { ExecutionMode, ExternalSystemEnvironment } from '@repix/contracts';
import type { ExternalSystemGeneratedSecretsDto } from '@repix/contracts';
import { useId, useState, type FormEvent, type ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { AddCircleIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { actionStudioApi } from './action-studio-api';
import { MODE_LABELS } from './action-studio-constants';

interface RegisterSystemFormProps {
  workspaceId: string;
  onCreated: (
    systemId: string,
    revealed: { systemName: string; secrets: ExternalSystemGeneratedSecretsDto } | null,
  ) => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}

export function RegisterSystemForm({
  workspaceId,
  onCreated,
  onError,
  onSuccess,
}: RegisterSystemFormProps): ReactElement {
  const { t, locale } = useLocale();
  const sysNameId = useId();
  const sysUrlId = useId();
  const sysEnvId = useId();
  const sysModeId = useId();
  const sysIdentityId = useId();
  const sysHandshakeId = useId();

  const [sysName, setSysName] = useState('');
  const [sysBaseUrl, setSysBaseUrl] = useState('https://');
  const [sysEnv, setSysEnv] = useState<ExternalSystemEnvironment>(
    ExternalSystemEnvironment.Staging,
  );
  const [sysMode, setSysMode] = useState<ExecutionMode>(ExecutionMode.BrowserProxy);
  const [sysIdentityEndpoint, setSysIdentityEndpoint] = useState('/api/me');
  const [sysHandshakeEndpoint, setSysHandshakeEndpoint] = useState('/api/repix/handshake');
  const [creating, setCreating] = useState(false);

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setCreating(true);
    onError(null);
    onSuccess(null);
    try {
      const created = await actionStudioApi.createSystem(workspaceId, {
        name: sysName.trim(),
        environment: sysEnv,
        executionMode: sysMode,
        baseUrl: sysBaseUrl.trim(),
        identityEndpoint:
          sysMode === ExecutionMode.UserTokenPassthrough ? sysIdentityEndpoint.trim() : null,
        handshakeEndpoint:
          sysMode === ExecutionMode.ServerActAs ? sysHandshakeEndpoint.trim() : null,
      });
      setSysName('');
      const hasSecrets = Boolean(
        created.generatedSecrets.jwtSigningSecret ||
        created.generatedSecrets.signingSecret ||
        created.generatedSecrets.serviceApiKey,
      );
      await onCreated(
        created.system.id,
        hasSecrets ? { systemName: created.system.name, secrets: created.generatedSecrets } : null,
      );
      onSuccess(t('copilotSystemCreated'));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <Card className="p-6">
      <CardHeader className="p-0">
        <CardTitle className="text-base">{t('copilotCreateSystemTitle')}</CardTitle>
        <CardDescription className="mt-1">{t('copilotCreateSystemDesc')}</CardDescription>
      </CardHeader>
      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id={sysNameId} label={t('copilotSystemNameLabel')} errorKey={null} required>
            <Input
              id={sysNameId}
              required
              value={sysName}
              onChange={(e) => setSysName(e.target.value)}
              placeholder={t('copilotSystemNamePlaceholder')}
            />
          </FormField>
          <FormField id={sysUrlId} label={t('copilotBaseUrlLabel')} errorKey={null} required>
            <Input
              id={sysUrlId}
              required
              dir="ltr"
              value={sysBaseUrl}
              onChange={(e) => setSysBaseUrl(e.target.value)}
              placeholder="https://crm.example.com"
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id={sysEnvId} label={t('copilotEnvLabel')} errorKey={null} required>
            <Listbox
              id={sysEnvId}
              aria-label={t('copilotEnvLabel')}
              value={sysEnv}
              onChange={setSysEnv}
              options={[
                { value: ExternalSystemEnvironment.Staging, label: 'Staging' },
                { value: ExternalSystemEnvironment.Production, label: 'Production' },
              ]}
            />
          </FormField>
          <FormField id={sysModeId} label={t('copilotModeLabel')} errorKey={null} required>
            <Listbox
              id={sysModeId}
              aria-label={t('copilotModeLabel')}
              value={sysMode}
              onChange={setSysMode}
              options={[
                { value: ExecutionMode.BrowserProxy, label: MODE_LABELS.browser_proxy[locale] },
                {
                  value: ExecutionMode.UserTokenPassthrough,
                  label: MODE_LABELS.user_token_passthrough[locale],
                },
                { value: ExecutionMode.ServerActAs, label: MODE_LABELS.server_act_as[locale] },
              ]}
            />
          </FormField>
        </div>
        {sysMode === ExecutionMode.UserTokenPassthrough ? (
          <FormField id={sysIdentityId} label={t('copilotIdentityEndpointLabel')} errorKey={null}>
            <Input
              id={sysIdentityId}
              dir="ltr"
              value={sysIdentityEndpoint}
              onChange={(e) => setSysIdentityEndpoint(e.target.value)}
            />
          </FormField>
        ) : null}
        {sysMode === ExecutionMode.ServerActAs ? (
          <FormField id={sysHandshakeId} label={t('copilotHandshakeEndpointLabel')} errorKey={null}>
            <Input
              id={sysHandshakeId}
              dir="ltr"
              value={sysHandshakeEndpoint}
              onChange={(e) => setSysHandshakeEndpoint(e.target.value)}
            />
          </FormField>
        ) : null}
        <div className="flex justify-end">
          <Button type="submit" disabled={creating}>
            {creating ? <Spinner /> : <AddCircleIcon aria-hidden="true" className="size-4" />}
            <span>{t('copilotCreateSystemButton')}</span>
          </Button>
        </div>
      </form>
    </Card>
  );
}
