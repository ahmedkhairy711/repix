import type { CopilotBrowserActorContextDto } from '@repix/contracts';
import { useCallback, useEffect, useState } from 'react';

export type WidgetSimulatedRole = 'owner' | 'admin' | 'agent';

const ROLE_STORAGE_KEY = 'repix_copilot_actor_role';

function readStoredActorRole(): WidgetSimulatedRole {
  if (typeof window === 'undefined') {
    return 'owner';
  }
  try {
    const val = window.localStorage.getItem(ROLE_STORAGE_KEY);
    if (val === 'owner' || val === 'admin' || val === 'agent') {
      return val;
    }
  } catch {
    // Ignore storage errors
  }
  return 'owner';
}

export interface RepixSessionActorState {
  activeActorRole: WidgetSimulatedRole;
  activeActorName: string | null;
  cycleActorRole: () => void;
  buildFallbackActorContext: () => CopilotBrowserActorContextDto;
}

export function useRepixSessionActor(apiBaseUrl: string | undefined): RepixSessionActorState {
  const [activeActorRole, setActiveActorRole] = useState<WidgetSimulatedRole>(readStoredActorRole);
  const [sessionActor, setSessionActor] = useState<{
    id: string;
    name: string;
    email: string;
    role: WidgetSimulatedRole;
  } | null>(null);

  const cycleActorRole = useCallback((): void => {
    setActiveActorRole((prev) => {
      const next: WidgetSimulatedRole =
        prev === 'owner' ? 'admin' : prev === 'admin' ? 'agent' : 'owner';
      try {
        window.localStorage.setItem(ROLE_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!apiBaseUrl || typeof fetch !== 'function') {
      return undefined;
    }
    const base = apiBaseUrl.replace(/\/+$/, '');
    const controller = new AbortController();
    async function loadRepixSession(): Promise<void> {
      try {
        const res = await fetch(`${base}/api/v1/auth/session`, {
          method: 'GET',
          credentials: 'include',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!res.ok) {
          return;
        }
        const body: unknown = await res.json();
        if (typeof body !== 'object' || body === null) {
          return;
        }
        const user = Reflect.get(body, 'user');
        const ws = Reflect.get(body, 'activeWorkspace');
        if (typeof user === 'object' && user !== null) {
          const id = Reflect.get(user, 'id');
          const fullName = Reflect.get(user, 'fullName');
          const email = Reflect.get(user, 'email');
          const rawRole = typeof ws === 'object' && ws !== null ? Reflect.get(ws, 'role') : null;
          const role: WidgetSimulatedRole =
            rawRole === 'admin' || rawRole === 'agent' || rawRole === 'owner' ? rawRole : 'owner';
          if (typeof id === 'string' && typeof fullName === 'string' && typeof email === 'string') {
            setSessionActor({ id, name: fullName, email, role });
            if (!window.localStorage.getItem(ROLE_STORAGE_KEY)) {
              setActiveActorRole(role);
            }
          }
        }
      } catch {
        // Ignore unauthenticated or cross-origin session check
      }
    }
    void loadRepixSession();
    return () => controller.abort();
  }, [apiBaseUrl]);

  const buildFallbackActorContext = useCallback((): CopilotBrowserActorContextDto => {
    if (sessionActor && sessionActor.role === activeActorRole) {
      return {
        externalUserId: sessionActor.id,
        name: sessionActor.name,
        email: sessionActor.email,
        roles: [sessionActor.role],
      };
    }
    const roleNames: Record<WidgetSimulatedRole, string> = {
      owner: 'Workspace Owner',
      admin: 'Workspace Admin',
      agent: 'Team Agent',
    };
    return {
      externalUserId: `browser_${activeActorRole}`,
      name: sessionActor ? `${sessionActor.name} (${activeActorRole})` : roleNames[activeActorRole],
      ...(sessionActor?.email ? { email: sessionActor.email } : {}),
      roles: [activeActorRole],
    };
  }, [activeActorRole, sessionActor]);

  return {
    activeActorRole,
    activeActorName: sessionActor?.name ?? null,
    cycleActorRole,
    buildFallbackActorContext,
  };
}
