import type {
  CreateWorkspaceInput,
  LanguageCode,
  SessionStateDto,
  WorkspaceSummaryDto,
} from '@repix/contracts';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { hasChosenLocale, useLocale } from '@/lib/i18n/locale-provider';
import { authApi } from './auth-api';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  status: AuthStatus;
  session: SessionStateDto | null;
  startGoogleSignIn: (locale: LanguageCode, returnTo?: string) => void;
  logout: () => Promise<void>;
  createWorkspace: (input: CreateWorkspaceInput) => Promise<WorkspaceSummaryDto>;
  switchWorkspace: (workspaceId: string) => Promise<SessionStateDto>;
  applySession: (nextSession: SessionStateDto) => void;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: ReactNode;
  initialSession?: SessionStateDto | null;
  skipInitialFetch?: boolean;
}

export function AuthProvider({
  children,
  initialSession = null,
  skipInitialFetch = false,
}: AuthProviderProps) {
  const { setLocale } = useLocale();
  const [status, setStatus] = useState<AuthStatus>(() => {
    if (initialSession) {
      return 'authenticated';
    }
    return skipInitialFetch ? 'unauthenticated' : 'loading';
  });
  const [session, setSession] = useState<SessionStateDto | null>(initialSession);

  const applyAuthenticatedSession = useCallback(
    (nextSession: SessionStateDto) => {
      setSession(nextSession);
      setStatus('authenticated');
      if (!hasChosenLocale()) {
        setLocale(
          nextSession.activeWorkspace?.defaultLanguage ?? nextSession.user.preferredLanguage,
        );
      }
    },
    [setLocale],
  );

  const refreshSession = useCallback(async () => {
    try {
      const current = await authApi.getSession();
      applyAuthenticatedSession(current);
    } catch {
      setSession(null);
      setStatus('unauthenticated');
    }
  }, [applyAuthenticatedSession]);

  useEffect(() => {
    if (skipInitialFetch || initialSession) {
      return undefined;
    }

    const controller = new AbortController();
    async function bootstrapSession(): Promise<void> {
      try {
        const loaded = await authApi.getSession(controller.signal);
        if (!controller.signal.aborted) {
          applyAuthenticatedSession(loaded);
        }
      } catch {
        if (!controller.signal.aborted) {
          setSession(null);
          setStatus('unauthenticated');
        }
      }
    }
    void bootstrapSession();

    return () => {
      controller.abort();
    };
  }, [applyAuthenticatedSession, initialSession, skipInitialFetch]);

  const startGoogleSignIn = useCallback((locale: LanguageCode, returnTo?: string): void => {
    if (returnTo !== undefined) {
      authApi.startGoogleSignIn(locale, returnTo);
      return;
    }
    authApi.startGoogleSignIn(locale);
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authApi.logout();
    } finally {
      setSession(null);
      setStatus('unauthenticated');
    }
  }, []);

  const createWorkspace = useCallback(
    async (input: CreateWorkspaceInput): Promise<WorkspaceSummaryDto> => {
      const createdWs = await authApi.createWorkspace(input);
      setSession((prev) => {
        if (!prev) {
          return prev;
        }
        const exists = prev.workspaces.some((item) => item.id === createdWs.id);
        return {
          ...prev,
          activeWorkspace: createdWs,
          workspaces: exists ? prev.workspaces : [...prev.workspaces, createdWs],
        };
      });
      setLocale(createdWs.defaultLanguage);
      return createdWs;
    },
    [setLocale],
  );

  const switchWorkspace = useCallback(
    async (workspaceId: string): Promise<SessionStateDto> => {
      const nextSession = await authApi.switchWorkspace(workspaceId);
      applyAuthenticatedSession(nextSession);
      return nextSession;
    },
    [applyAuthenticatedSession],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      startGoogleSignIn,
      logout,
      createWorkspace,
      switchWorkspace,
      applySession: applyAuthenticatedSession,
      refreshSession,
    }),
    [
      status,
      session,
      startGoogleSignIn,
      logout,
      createWorkspace,
      switchWorkspace,
      applyAuthenticatedSession,
      refreshSession,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
