import type {
  CreateWorkspaceInput,
  LoginInput,
  RegisterInput,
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
import { useLocale } from '@/lib/i18n/locale-provider';
import { authApi } from './auth-api';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  status: AuthStatus;
  session: SessionStateDto | null;
  register: (input: RegisterInput) => Promise<SessionStateDto>;
  login: (input: LoginInput) => Promise<SessionStateDto>;
  logout: () => Promise<void>;
  createWorkspace: (input: CreateWorkspaceInput) => Promise<WorkspaceSummaryDto>;
  switchWorkspace: (workspaceId: string) => Promise<SessionStateDto>;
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
      const targetLocale =
        nextSession.activeWorkspace?.defaultLanguage ?? nextSession.user.preferredLanguage;
      setLocale(targetLocale);
    },
    [setLocale],
  );

  const refreshSession = useCallback(async () => {
    try {
      const current = await authApi.getSession();
      setSession(current);
      setStatus('authenticated');
    } catch {
      setSession(null);
      setStatus('unauthenticated');
    }
  }, []);

  useEffect(() => {
    if (skipInitialFetch || initialSession) {
      return undefined;
    }

    const controller = new AbortController();
    async function bootstrapSession(): Promise<void> {
      try {
        const loaded = await authApi.getSession(controller.signal);
        if (!controller.signal.aborted) {
          setSession(loaded);
          setStatus('authenticated');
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
  }, [initialSession, skipInitialFetch]);

  const register = useCallback(
    async (input: RegisterInput): Promise<SessionStateDto> => {
      const created = await authApi.register(input);
      applyAuthenticatedSession(created);
      return created;
    },
    [applyAuthenticatedSession],
  );

  const login = useCallback(
    async (input: LoginInput): Promise<SessionStateDto> => {
      const signedIn = await authApi.login(input);
      applyAuthenticatedSession(signedIn);
      return signedIn;
    },
    [applyAuthenticatedSession],
  );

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
      register,
      login,
      logout,
      createWorkspace,
      switchWorkspace,
      refreshSession,
    }),
    [status, session, register, login, logout, createWorkspace, switchWorkspace, refreshSession],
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
