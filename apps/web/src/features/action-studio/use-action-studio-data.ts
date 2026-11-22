import { ApprovalRequestStatus } from '@repix/contracts';
import type { ActionDefinitionDto, ApprovalRequestDto, ExternalSystemDto } from '@repix/contracts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocale } from '@/lib/i18n/locale-provider';
import { actionStudioApi } from './action-studio-api';

export function useActionStudioData(workspaceId: string | null) {
  const { t } = useLocale();
  const [loading, setLoading] = useState(true);
  const [loadedActionsSystemId, setLoadedActionsSystemId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [systems, setSystems] = useState<ExternalSystemDto[]>([]);
  const [selectedSystemId, setSelectedSystemId] = useState('');
  const [actions, setActions] = useState<ActionDefinitionDto[]>([]);
  const [selectedActionId, setSelectedActionId] = useState('');
  const [approvals, setApprovals] = useState<ApprovalRequestDto[]>([]);

  const selectedSystem = useMemo(
    () => systems.find((s) => s.id === selectedSystemId) ?? systems[0] ?? null,
    [systems, selectedSystemId],
  );

  const selectedAction = useMemo(
    () => actions.find((a) => a.id === selectedActionId) ?? null,
    [actions, selectedActionId],
  );

  const pendingApprovalsCount = useMemo(
    () => approvals.filter((a) => a.status === ApprovalRequestStatus.Pending).length,
    [approvals],
  );

  const reloadWorkspaceData = useCallback(async (wsId: string): Promise<void> => {
    const [nextSystems, nextApprovals] = await Promise.all([
      actionStudioApi.listSystems(wsId),
      actionStudioApi.listApprovals(wsId),
    ]);
    setSystems(nextSystems);
    setApprovals(nextApprovals);
    setSelectedSystemId((prev) =>
      nextSystems.some((s) => s.id === prev) ? prev : (nextSystems[0]?.id ?? ''),
    );
  }, []);

  const triggerReload = useCallback((): void => {
    if (!workspaceId) {
      return;
    }
    const wsId = workspaceId;
    setLoading(true);
    setLoadError(null);
    setErrorMsg(null);
    void (async () => {
      try {
        await reloadWorkspaceData(wsId);
      } catch (err: unknown) {
        setLoadError(err instanceof Error ? err.message : t('copilotStudioLoadError'));
      } finally {
        setLoading(false);
      }
    })();
  }, [reloadWorkspaceData, t, workspaceId]);

  const reloadActions = useCallback(async (wsId: string, systemId: string): Promise<void> => {
    const nextActions = await actionStudioApi.listActions(wsId, systemId);
    setActions(nextActions);
    setLoadedActionsSystemId(systemId);
    setSelectedActionId((prev) =>
      nextActions.some((a) => a.id === prev) ? prev : (nextActions[0]?.id ?? ''),
    );
  }, []);

  const reloadApprovals = useCallback(async (wsId: string): Promise<void> => {
    const nextApprovals = await actionStudioApi.listApprovals(wsId);
    setApprovals(nextApprovals);
  }, []);

  useEffect(() => {
    if (!workspaceId) {
      return undefined;
    }
    const wsId = workspaceId;
    const controller = new AbortController();
    async function run(): Promise<void> {
      try {
        const [nextSystems, nextApprovals] = await Promise.all([
          actionStudioApi.listSystems(wsId, controller.signal),
          actionStudioApi.listApprovals(wsId, undefined, controller.signal),
        ]);
        if (!controller.signal.aborted) {
          setSystems(nextSystems);
          setApprovals(nextApprovals);
          setSelectedSystemId(nextSystems[0]?.id ?? '');
          setLoadError(null);
          setErrorMsg(null);
          setLoading(false);
        }
      } catch (err: unknown) {
        if (!controller.signal.aborted) {
          setLoadError(err instanceof Error ? err.message : t('copilotStudioLoadError'));
          setLoading(false);
        }
      }
    }
    void run();
    return () => controller.abort();
  }, [workspaceId, t]);

  useEffect(() => {
    if (!workspaceId || !selectedSystem) {
      return undefined;
    }
    const wsId = workspaceId;
    const systemId = selectedSystem.id;
    const controller = new AbortController();
    async function run(): Promise<void> {
      try {
        const nextActions = await actionStudioApi.listActions(wsId, systemId, controller.signal);
        if (!controller.signal.aborted) {
          setActions(nextActions);
          setSelectedActionId(nextActions[0]?.id ?? '');
          setLoadedActionsSystemId(systemId);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoadedActionsSystemId(systemId);
        }
      }
    }
    void run();
    return () => controller.abort();
  }, [workspaceId, selectedSystem]);

  const loadingActions = Boolean(selectedSystem && loadedActionsSystemId !== selectedSystem.id);

  const copyToClipboard = useCallback(
    async (value: string): Promise<void> => {
      try {
        await navigator.clipboard.writeText(value);
        setSuccessMsg(t('copilotCopiedNotice'));
      } catch {
        // Clipboard may be restricted in non-HTTPS test environments
      }
    },
    [t],
  );

  return {
    loading,
    loadingActions,
    loadError,
    errorMsg,
    successMsg,
    setErrorMsg,
    setSuccessMsg,
    systems,
    selectedSystem,
    selectedSystemId,
    setSelectedSystemId,
    actions,
    selectedAction,
    selectedActionId,
    setSelectedActionId,
    approvals,
    pendingApprovalsCount,
    triggerReload,
    reloadWorkspaceData,
    reloadActions,
    reloadApprovals,
    copyToClipboard,
  };
}
