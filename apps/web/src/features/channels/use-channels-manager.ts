import { AuthErrorCode, type ChannelDto, type ChannelProviderKind } from '@repix/contracts';
import { useCallback, useEffect, useState } from 'react';
import { ApiClientError, resolveApiUrl } from '@/lib/api-client';
import type { MessageKey } from '@/lib/i18n/messages';
import { channelsApi } from './channels-api';

function mapChannelErrorKey(error: unknown): MessageKey {
  if (error instanceof ApiClientError) {
    if (error.code === AuthErrorCode.ChannelAccountAlreadyLinked) {
      return 'channelsErrorAlreadyLinked';
    }
    if (error.code === AuthErrorCode.WebhookProviderNotFound) {
      return 'channelsErrorProviderUnconfigured';
    }
  }
  return 'channelsErrorActionFailed';
}

export function useChannelsManager(workspaceId: string | null, canManage: boolean) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [channels, setChannels] = useState<ChannelDto[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<ChannelDto | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [actionError, setActionError] = useState<MessageKey | null>(null);
  const [actionSuccess, setActionSuccess] = useState<MessageKey | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState<ChannelProviderKind | null>(null);

  const reloadChannels = useCallback(async (): Promise<void> => {
    if (!workspaceId) {
      return;
    }
    try {
      const res = await channelsApi.list(workspaceId);
      setChannels(res.items);
      setLoadError(false);
      setLoading(false);
    } catch {
      setLoadError(true);
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) {
      return undefined;
    }
    const wsId = workspaceId;
    const controller = new AbortController();
    async function run(): Promise<void> {
      try {
        const res = await channelsApi.list(wsId, controller.signal);
        if (!controller.signal.aborted) {
          setChannels(res.items);
          setLoadError(false);
          setLoading(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoadError(true);
          setLoading(false);
        }
      }
    }
    void run();
    return () => controller.abort();
  }, [workspaceId]);

  const connectChannel = useCallback(
    async (input: {
      provider: ChannelProviderKind;
      externalAccountId: string;
      displayName: string;
      accessToken: string;
    }): Promise<boolean> => {
      if (!workspaceId || !canManage || submitting) {
        return false;
      }
      setSubmitting(true);
      setActionError(null);
      setActionSuccess(null);
      try {
        const connected = await channelsApi.connect(workspaceId, {
          provider: input.provider,
          externalAccountId: input.externalAccountId.trim(),
          displayName: input.displayName.trim(),
          accessToken: input.accessToken.trim(),
        });
        setChannels((prev) => [...prev.filter((item) => item.id !== connected.id), connected]);
        setActionSuccess('channelsConnectedSuccess');
        return true;
      } catch (error: unknown) {
        setActionError(mapChannelErrorKey(error));
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [canManage, submitting, workspaceId],
  );

  const refreshChannel = useCallback(
    async (channelId: string): Promise<void> => {
      if (!workspaceId || !canManage) {
        return;
      }
      setRefreshingId(channelId);
      setActionError(null);
      setActionSuccess(null);
      try {
        const updated = await channelsApi.refresh(workspaceId, channelId);
        setChannels((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      } catch (error: unknown) {
        setActionError(mapChannelErrorKey(error));
      } finally {
        setRefreshingId(null);
      }
    },
    [canManage, workspaceId],
  );

  const confirmDisconnect = useCallback(async (): Promise<void> => {
    if (!workspaceId || !canManage || !disconnectTarget) {
      return;
    }
    setDisconnecting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const updated = await channelsApi.disconnect(workspaceId, disconnectTarget.id);
      setChannels((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setDisconnectTarget(null);
      setActionSuccess('channelsDisconnectedSuccess');
    } catch (error: unknown) {
      setActionError(mapChannelErrorKey(error));
    } finally {
      setDisconnecting(false);
    }
  }, [canManage, disconnectTarget, workspaceId]);

  const copyWebhookUrl = useCallback(async (kind: ChannelProviderKind): Promise<void> => {
    const relative = resolveApiUrl(`/api/v1/webhooks/${kind}`);
    const fullUrl = relative.startsWith('http') ? relative : `${window.location.origin}${relative}`;
    await navigator.clipboard?.writeText(fullUrl).catch(() => undefined);
    setCopiedWebhook(kind);
    window.setTimeout(() => {
      setCopiedWebhook((current) => (current === kind ? null : current));
    }, 2000);
  }, []);

  return {
    loading,
    loadError,
    channels,
    submitting,
    refreshingId,
    disconnectTarget,
    setDisconnectTarget,
    disconnecting,
    actionError,
    actionSuccess,
    copiedWebhook,
    reloadChannels,
    connectChannel,
    refreshChannel,
    confirmDisconnect,
    copyWebhookUrl,
  };
}
