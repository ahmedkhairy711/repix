import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '@/features/auth/auth-api';
import { ApiClientError } from '@/lib/api-client';
import { App } from './app';

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.history.pushState({}, '', '/');
  });

  it('redirects unauthenticated visitors to /login with the Repix brand promise', async () => {
    vi.spyOn(authApi, 'getSession').mockRejectedValue(
      new ApiClientError(401, {
        code: 'UNAUTHENTICATED',
        message: 'Authentication required.',
      }),
    );

    render(<App />);

    expect(screen.getByRole('status')).toHaveTextContent(/loading your workspace/i);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in to repix/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument();
    expect(screen.getByText(/conversations into customers/i)).toBeInTheDocument();
  });

  it('renders the active workspace shell and MVP channels when authenticated', async () => {
    vi.spyOn(authApi, 'getSession').mockResolvedValue({
      user: {
        id: 'u-1',
        email: 'ahmed@noorclinic.com',
        fullName: 'Ahmed Khairy',
        preferredLanguage: 'en',
      },
      activeWorkspace: {
        id: 'ws-1',
        name: 'Noor Clinic',
        slug: 'noor-clinic',
        defaultLanguage: 'en',
        timezone: 'Africa/Cairo',
        role: 'owner',
      },
      workspaces: [
        {
          id: 'ws-1',
          name: 'Noor Clinic',
          slug: 'noor-clinic',
          defaultLanguage: 'en',
          timezone: 'Africa/Cairo',
          role: 'owner',
        },
      ],
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /your workspace is ready/i })).toBeInTheDocument();
    });

    const channels = screen.getByRole('list', { name: /supported channels/i });
    expect(channels).toHaveTextContent('WhatsApp');
    expect(channels).toHaveTextContent('Messenger');
  });
});
