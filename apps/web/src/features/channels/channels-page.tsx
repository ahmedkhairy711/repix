import { ChannelProviderKind, ChannelStatus, TenantRole } from '@repix/contracts';
import { useId, useState, type FormEvent, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField } from '@/components/ui/form-field';
import {
  ChatRoundDotsIcon,
  CheckIcon,
  CopyIcon,
  RestartIcon,
  ShieldUserIcon,
  TrashBinMinimalisticIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/features/auth/auth-provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { useChannelsManager } from './use-channels-manager';

const STATUS_BADGE: Record<
  ChannelStatus,
  { variant: 'success' | 'warning' | 'outline'; labelKey: MessageKey }
> = {
  connected: { variant: 'success', labelKey: 'channelsStatusConnected' },
  needs_attention: { variant: 'warning', labelKey: 'channelsStatusAttention' },
  disconnected: { variant: 'outline', labelKey: 'channelsStatusDisconnected' },
};

export function ChannelsPage(): ReactElement {
  const { session } = useAuth();
  const { t } = useLocale();
  const workspace = session?.activeWorkspace ?? null;
  const canManage = workspace?.role === TenantRole.Owner || workspace?.role === TenantRole.Admin;

  const accountIdField = useId();
  const displayNameField = useId();
  const tokenField = useId();

  const [provider, setProvider] = useState<ChannelProviderKind>(ChannelProviderKind.WhatsApp);
  const [externalAccountId, setExternalAccountId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [accessToken, setAccessToken] = useState('');

  const mgr = useChannelsManager(workspace?.id ?? null, canManage);

  const handleConnect = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const ok = await mgr.connectChannel({ provider, externalAccountId, displayName, accessToken });
    if (ok) {
      setExternalAccountId('');
      setDisplayName('');
      setAccessToken('');
    }
  };

  if (mgr.loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3">
        <Spinner />
        <span className="text-sm text-muted-foreground">{t('channelsLoading')}</span>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 text-start sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
            <ChatRoundDotsIcon aria-hidden="true" className="size-6 text-primary" />
            <span>{t('channelsTitle')}</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('channelsSubtitle')}</p>
        </div>
        {!canManage ? (
          <Badge variant="outline">
            <ShieldUserIcon aria-hidden="true" className="size-3.5" />
            <span>{t('aiReadOnlyBadge')}</span>
          </Badge>
        ) : null}
      </header>

      {mgr.loadError ? (
        <Alert variant="error">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{t('channelsLoadError')}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void mgr.reloadChannels()}
            >
              {t('retryAction')}
            </Button>
          </div>
        </Alert>
      ) : null}

      {mgr.actionError ? <Alert variant="error">{t(mgr.actionError)}</Alert> : null}
      {mgr.actionSuccess ? <Alert variant="success">{t(mgr.actionSuccess)}</Alert> : null}

      <Card className="p-6">
        <CardHeader className="p-0">
          <CardTitle className="text-base">{t('channelsConnectedTitle')}</CardTitle>
          <CardDescription className="mt-1">{t('channelsConnectedDesc')}</CardDescription>
        </CardHeader>

        {mgr.channels.length === 0 ? (
          <p className="mt-4 rounded-sm border border-dashed border-border p-4 text-sm text-muted-foreground">
            {t('channelsEmpty')}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border/70">
            {mgr.channels.map((channel) => {
              const statusMeta = STATUS_BADGE[channel.status];
              return (
                <li
                  key={channel.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">{channel.displayName}</span>
                      <Badge variant="outline">
                        {channel.provider === ChannelProviderKind.Messenger
                          ? t('channelMessenger')
                          : t('channelWhatsApp')}
                      </Badge>
                      <Badge variant={statusMeta.variant}>{t(statusMeta.labelKey)}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      <span dir="ltr" className="font-mono">
                        {channel.externalAccountId}
                      </span>
                      {channel.statusErrorCode ? ` · ${channel.statusErrorCode}` : ''}
                    </p>
                  </div>

                  {canManage && channel.status !== ChannelStatus.Disconnected ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={mgr.refreshingId === channel.id}
                        onClick={() => void mgr.refreshChannel(channel.id)}
                      >
                        {mgr.refreshingId === channel.id ? (
                          <Spinner />
                        ) : (
                          <RestartIcon aria-hidden="true" className="size-4" />
                        )}
                        <span>{t('channelsRefreshButton')}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => mgr.setDisconnectTarget(channel)}
                      >
                        <TrashBinMinimalisticIcon aria-hidden="true" className="size-4" />
                        <span>{t('channelsDisconnectButton')}</span>
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {canManage ? (
        <Card className="p-6">
          <CardHeader className="p-0">
            <CardTitle className="text-base">{t('channelsConnectTitle')}</CardTitle>
            <CardDescription className="mt-1">{t('channelsConnectDesc')}</CardDescription>
          </CardHeader>

          <form onSubmit={(event) => void handleConnect(event)} className="mt-5 space-y-4">
            <div className="space-y-2">
              <span className="block text-sm font-medium text-foreground">
                {t('channelsProviderLabel')}
              </span>
              <SegmentedTabs
                label={t('channelsProviderLabel')}
                value={provider}
                onChange={setProvider}
                options={[
                  { value: ChannelProviderKind.WhatsApp, label: t('channelWhatsApp') },
                  { value: ChannelProviderKind.Messenger, label: t('channelMessenger') },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                id={accountIdField}
                label={
                  provider === ChannelProviderKind.Messenger
                    ? t('channelsPageIdLabel')
                    : t('channelsPhoneNumberIdLabel')
                }
                errorKey={null}
                required
              >
                <Input
                  id={accountIdField}
                  dir="ltr"
                  value={externalAccountId}
                  onChange={(event) => setExternalAccountId(event.target.value)}
                  placeholder={
                    provider === ChannelProviderKind.Messenger
                      ? '100000000000001'
                      : '104920193847561'
                  }
                  required
                />
              </FormField>

              <FormField
                id={displayNameField}
                label={t('channelsDisplayNameLabel')}
                errorKey={null}
                required
              >
                <Input
                  id={displayNameField}
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder={
                    provider === ChannelProviderKind.Messenger
                      ? t('channelsMessengerNamePlaceholder')
                      : t('channelsWhatsAppNamePlaceholder')
                  }
                  required
                />
              </FormField>
            </div>

            <FormField
              id={tokenField}
              label={t('channelsAccessTokenLabel')}
              hint={t('channelsAccessTokenHint')}
              errorKey={null}
              required
            >
              <Input
                id={tokenField}
                type="password"
                dir="ltr"
                autoComplete="off"
                value={accessToken}
                onChange={(event) => setAccessToken(event.target.value)}
                placeholder="EAA..."
                required
              />
            </FormField>

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                disabled={
                  mgr.submitting ||
                  externalAccountId.trim().length < 2 ||
                  displayName.trim().length < 2 ||
                  accessToken.trim().length < 8
                }
              >
                {mgr.submitting ? <Spinner /> : null}
                <span>{t('channelsConnectButton')}</span>
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card className="p-6">
        <CardHeader className="p-0">
          <CardTitle className="text-base">{t('channelsWebhookTitle')}</CardTitle>
          <CardDescription className="mt-1">{t('channelsWebhookDesc')}</CardDescription>
        </CardHeader>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {([ChannelProviderKind.WhatsApp, ChannelProviderKind.Messenger] as const).map((kind) => (
            <div
              key={kind}
              className="flex items-center justify-between gap-2 rounded-sm border border-border bg-muted/30 p-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-foreground">
                  {kind === ChannelProviderKind.Messenger
                    ? t('channelMessenger')
                    : t('channelWhatsApp')}
                </p>
                <p dir="ltr" className="truncate font-mono text-xs text-muted-foreground">
                  /api/v1/webhooks/{kind}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void mgr.copyWebhookUrl(kind)}
              >
                {mgr.copiedWebhook === kind ? (
                  <CheckIcon aria-hidden="true" className="size-4 text-primary" />
                ) : (
                  <CopyIcon aria-hidden="true" className="size-4" />
                )}
                <span>{mgr.copiedWebhook === kind ? t('copiedLabel') : t('copyLabel')}</span>
              </Button>
            </div>
          ))}
        </div>
      </Card>

      <ConfirmDialog
        open={mgr.disconnectTarget !== null}
        title={t('channelsDisconnectConfirmTitle')}
        description={t('channelsDisconnectConfirmDesc')}
        confirmLabel={t('channelsDisconnectButton')}
        cancelLabel={t('aiCancel')}
        busy={mgr.disconnecting}
        onConfirm={() => void mgr.confirmDisconnect()}
        onCancel={() => mgr.setDisconnectTarget(null)}
      />
    </div>
  );
}
