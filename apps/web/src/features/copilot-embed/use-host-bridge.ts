import type {
  CopilotFormFillItemDto,
  CopilotLocalFetchEventPayload,
  CopilotPageContextDto,
  CopilotPageSnapshotDto,
  HostToWidgetMessage,
  WidgetToHostMessage,
} from '@repix/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  readQueryConfig,
  resolveEmbedApiBaseUrl,
  type EmbedConfig,
  type HostFormFillResult,
  type HostIdentityResult,
  type HostLocalFetchResult,
} from './copilot-embed-types';
import { useRepixSessionActor, type WidgetSimulatedRole } from './use-repix-session-actor';

export type { WidgetSimulatedRole };

interface PendingTokenReply {
  resolve: (result: HostIdentityResult) => void;
}

interface PendingLocalFetchReply {
  resolve: (result: HostLocalFetchResult) => void;
}

function isHostMessage(data: unknown): data is HostToWidgetMessage {
  if (typeof data !== 'object' || data === null || !('type' in data)) {
    return false;
  }
  const { type } = data;
  return (
    type === 'REPIX_INIT' ||
    type === 'REPIX_CONTEXT_UPDATE' ||
    type === 'REPIX_TOKEN_RESPONSE' ||
    type === 'REPIX_LOCAL_FETCH_RESULT' ||
    type === 'REPIX_THEME_UPDATE' ||
    type === 'REPIX_TOGGLE_OPEN' ||
    type === 'REPIX_PAGE_SNAPSHOT_RESPONSE' ||
    type === 'REPIX_FORM_FILL_RESULT'
  );
}

function postToHost(message: WidgetToHostMessage, targetOrigin = '*'): void {
  if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
    window.parent.postMessage(message, targetOrigin);
  }
}

export interface HostBridgeState {
  config: EmbedConfig | null;
  pageContext: CopilotPageContextDto | undefined;
  activeActorRole: WidgetSimulatedRole;
  activeActorName: string | null;
  cycleActorRole: () => void;
  requestHostIdentity: () => Promise<HostIdentityResult>;
  requestHostLocalFetch: (
    instruction: CopilotLocalFetchEventPayload,
  ) => Promise<HostLocalFetchResult>;
  requestPageSnapshot: () => Promise<CopilotPageSnapshotDto | null>;
  requestFormFill: (fields: CopilotFormFillItemDto[]) => Promise<HostFormFillResult>;
  notifyActionCompleted: (payload: {
    actionSlug: string;
    executionId: string;
    status: 'completed' | 'failed';
    resultData?: unknown;
  }) => void;
  notifyThemeChanged: (theme: 'light' | 'dark') => void;
  navigateHost: (path: string) => void;
  closeWidget: () => void;
}

/**
 * Owns the isolated iframe <-> host CRM `postMessage` bridge, identity token
 * RPC, Level 1 (`browser_proxy`) local fetch handoff, and host theme sync.
 */
export function useHostBridge(onHostInit?: (publicKey: string) => void): HostBridgeState {
  const [config, setConfig] = useState<EmbedConfig | null>(() => readQueryConfig());
  const [pageContext, setPageContext] = useState<CopilotPageContextDto | undefined>(undefined);
  const sessionActorState = useRepixSessionActor(config?.apiBaseUrl);

  const hostOriginRef = useRef<string | null>(null);
  const tokenWaitersRef = useRef<Map<string, PendingTokenReply>>(new Map());
  const localFetchWaitersRef = useRef<Map<string, PendingLocalFetchReply>>(new Map());
  const snapshotWaitersRef = useRef<Map<string, (snap: CopilotPageSnapshotDto | null) => void>>(
    new Map(),
  );
  const formFillWaitersRef = useRef<Map<string, (res: HostFormFillResult) => void>>(new Map());
  const onHostInitRef = useRef(onHostInit);
  useEffect(() => {
    onHostInitRef.current = onHostInit;
  }, [onHostInit]);

  useEffect(() => {
    function handleMessage(event: MessageEvent<unknown>): void {
      if (!isHostMessage(event.data)) {
        return;
      }
      const incomingOrigin = event.origin && event.origin !== 'null' ? event.origin : null;
      if (hostOriginRef.current && incomingOrigin && incomingOrigin !== hostOriginRef.current) {
        return;
      }
      const msg = event.data;
      switch (msg.type) {
        case 'REPIX_INIT': {
          if (incomingOrigin && !hostOriginRef.current) {
            hostOriginRef.current = incomingOrigin;
          }
          setConfig({
            publicKey: msg.publicKey,
            apiBaseUrl: resolveEmbedApiBaseUrl(msg.apiBaseUrl),
            locale: msg.locale,
            accentColor: msg.accentColor,
            theme: msg.theme,
          });
          onHostInitRef.current?.(msg.publicKey);
          break;
        }
        case 'REPIX_CONTEXT_UPDATE': {
          setPageContext(msg.context);
          break;
        }
        case 'REPIX_TOKEN_RESPONSE': {
          const waiter = tokenWaitersRef.current.get(msg.requestId);
          if (waiter) {
            tokenWaitersRef.current.delete(msg.requestId);
            waiter.resolve({
              token: msg.token,
              browserActorContext: msg.browserActorContext,
            });
          }
          break;
        }
        case 'REPIX_LOCAL_FETCH_RESULT': {
          const waiter = localFetchWaitersRef.current.get(msg.executionId);
          if (waiter) {
            localFetchWaitersRef.current.delete(msg.executionId);
            waiter.resolve({
              ok: msg.ok,
              httpStatus: msg.httpStatus,
              redactedData: msg.redactedData,
              errorMessage: msg.errorMessage,
            });
          }
          break;
        }
        case 'REPIX_THEME_UPDATE': {
          setConfig((prev) => (prev ? { ...prev, theme: msg.theme } : prev));
          break;
        }
        case 'REPIX_TOGGLE_OPEN':
          break;
        case 'REPIX_PAGE_SNAPSHOT_RESPONSE': {
          const resolveSnap = snapshotWaitersRef.current.get(msg.requestId);
          if (resolveSnap) {
            snapshotWaitersRef.current.delete(msg.requestId);
            resolveSnap(msg.snapshot);
          }
          break;
        }
        case 'REPIX_FORM_FILL_RESULT': {
          const resolveFill = formFillWaitersRef.current.get(msg.requestId);
          if (resolveFill) {
            formFillWaitersRef.current.delete(msg.requestId);
            resolveFill({
              filledCount: msg.filledCount,
              skippedFields: msg.skippedFields,
              errorMessage: msg.errorMessage,
            });
          }
          break;
        }
      }
    }

    window.addEventListener('message', handleMessage);
    postToHost({ type: 'REPIX_READY' });
    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  const { buildFallbackActorContext } = sessionActorState;

  const requestHostIdentity = useCallback((): Promise<HostIdentityResult> => {
    const fallbackCtx = buildFallbackActorContext();
    if (typeof window === 'undefined' || !window.parent || window.parent === window) {
      return Promise.resolve({ token: null, browserActorContext: fallbackCtx });
    }
    const requestId = `tok-${String(Date.now())}-${String(Math.random()).slice(2, 8)}`;
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        tokenWaitersRef.current.delete(requestId);
        resolve({ token: null, browserActorContext: fallbackCtx });
      }, 2500);
      tokenWaitersRef.current.set(requestId, {
        resolve: (result) => {
          window.clearTimeout(timer);
          resolve({
            token: result.token,
            browserActorContext: result.browserActorContext ?? fallbackCtx,
          });
        },
      });
      postToHost({ type: 'REPIX_TOKEN_REQUEST', requestId }, hostOriginRef.current ?? '*');
    });
  }, [buildFallbackActorContext]);

  const requestHostLocalFetch = useCallback(
    (instruction: CopilotLocalFetchEventPayload): Promise<HostLocalFetchResult> => {
      return new Promise((resolve) => {
        const timer = window.setTimeout(() => {
          localFetchWaitersRef.current.delete(instruction.executionId);
          resolve({
            ok: false,
            httpStatus: null,
            redactedData: null,
            errorMessage: 'Local browser fetch timed out.',
          });
        }, 15_000);
        localFetchWaitersRef.current.set(instruction.executionId, {
          resolve: (result) => {
            window.clearTimeout(timer);
            resolve(result);
          },
        });
        postToHost(
          { type: 'REPIX_LOCAL_FETCH_REQUEST', instruction },
          hostOriginRef.current ?? '*',
        );
      });
    },
    [],
  );

  const requestPageSnapshot = useCallback((): Promise<CopilotPageSnapshotDto | null> => {
    if (typeof window === 'undefined' || !window.parent || window.parent === window) {
      return Promise.resolve(null);
    }
    const requestId = `snap-${String(Date.now())}-${String(Math.random()).slice(2, 8)}`;
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        snapshotWaitersRef.current.delete(requestId);
        resolve(null);
      }, 2000);
      snapshotWaitersRef.current.set(requestId, (snapshot) => {
        window.clearTimeout(timer);
        resolve(snapshot);
      });
      postToHost({ type: 'REPIX_PAGE_SNAPSHOT_REQUEST', requestId }, hostOriginRef.current ?? '*');
    });
  }, []);

  const requestFormFill = useCallback(
    (fields: CopilotFormFillItemDto[]): Promise<HostFormFillResult> => {
      if (typeof window === 'undefined' || !window.parent || window.parent === window) {
        return Promise.resolve({
          filledCount: 0,
          skippedFields: fields.map((f) => f.label || f.fieldKey),
          errorMessage: 'Not connected to a host page.',
        });
      }
      const requestId = `fill-${String(Date.now())}-${String(Math.random()).slice(2, 8)}`;
      return new Promise((resolve) => {
        const timer = window.setTimeout(() => {
          formFillWaitersRef.current.delete(requestId);
          resolve({
            filledCount: 0,
            skippedFields: fields.map((f) => f.label || f.fieldKey),
            errorMessage: 'Form fill request timed out.',
          });
        }, 3000);
        formFillWaitersRef.current.set(requestId, (res) => {
          window.clearTimeout(timer);
          resolve(res);
        });
        postToHost(
          { type: 'REPIX_FORM_FILL_REQUEST', requestId, fields },
          hostOriginRef.current ?? '*',
        );
      });
    },
    [],
  );

  const notifyActionCompleted = useCallback(
    (payload: {
      actionSlug: string;
      executionId: string;
      status: 'completed' | 'failed';
      resultData?: unknown;
    }): void => {
      postToHost({ type: 'REPIX_ACTION_COMPLETED', ...payload }, hostOriginRef.current ?? '*');
    },
    [],
  );

  const navigateHost = useCallback((path: string): void => {
    if (path.startsWith('/') && !path.startsWith('//')) {
      postToHost({ type: 'REPIX_NAVIGATE', path }, hostOriginRef.current ?? '*');
    }
  }, []);

  const notifyThemeChanged = useCallback((theme: 'light' | 'dark'): void => {
    postToHost({ type: 'REPIX_THEME_CHANGED', theme }, hostOriginRef.current ?? '*');
  }, []);

  const closeWidget = useCallback((): void => {
    postToHost({ type: 'REPIX_RESIZE_STATE', open: false }, hostOriginRef.current ?? '*');
  }, []);

  return {
    config,
    pageContext,
    activeActorRole: sessionActorState.activeActorRole,
    activeActorName: sessionActorState.activeActorName,
    cycleActorRole: sessionActorState.cycleActorRole,
    requestHostIdentity,
    requestHostLocalFetch,
    requestPageSnapshot,
    requestFormFill,
    notifyActionCompleted,
    notifyThemeChanged,
    navigateHost,
    closeWidget,
  };
}
