import { AuthErrorCode } from '@repix/contracts';
import type {
  BusinessProfileDto,
  SessionStateDto,
  TenantRole,
  WeeklyHours,
} from '@repix/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { authApi } from '@/features/auth/auth-api';
import { AuthProvider } from '@/features/auth/auth-provider';
import { ApiClientError } from '@/lib/api-client';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { businessApi } from './business-api';

const HOURS: WeeklyHours = {
  sun: { mode: 'ranges', ranges: [{ open: '10:00', close: '14:00' }] },
  mon: { mode: 'closed' },
  tue: { mode: 'closed' },
  wed: { mode: 'closed' },
  thu: { mode: 'closed' },
  fri: { mode: 'closed' },
  sat: { mode: 'open24' },
};

const PROFILE: BusinessProfileDto = {
  workspaceId: 'ws-1',
  displayName: 'Noor Clinic',
  category: 'clinic_medical',
  categoryCustomLabel: null,
  description: null,
  defaultLanguage: 'en',
  timezone: 'Africa/Cairo',
  publicPhone: '+201012345678',
  publicWhatsapp: null,
  businessEmail: null,
  website: null,
  governorateCity: 'Menoufia',
  streetAddress: null,
  mapLink: null,
  workingHours: HOURS,
  version: 3,
  hoursVersion: 2,
  isComplete: true,
  lastUpdatedByName: 'Mona Adel',
  lastUpdatedAt: '2026-11-01T10:00:00.000Z',
};

function session(role: TenantRole): SessionStateDto {
  const workspace = {
    id: 'ws-1',
    name: 'Noor Clinic',
    slug: 'noor-clinic',
    defaultLanguage: 'en' as const,
    timezone: 'Africa/Cairo',
    role,
  };
  return {
    user: { id: 'u-1', email: 'a@noor.eg', fullName: 'Ahmed', preferredLanguage: 'en' },
    activeWorkspace: workspace,
    workspaces: [workspace],
  };
}

function renderPage(role: TenantRole): void {
  vi.spyOn(authApi, 'getSession').mockResolvedValue(session(role));
  render(
    <LocaleProvider initialLocale="en">
      <AuthProvider>
        <MemoryRouter initialEntries={['/app/settings/business']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </LocaleProvider>,
  );
}

describe('BusinessProfilePage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('saves with the loaded version and shows who last updated it', async () => {
    const user = userEvent.setup();
    vi.spyOn(businessApi, 'getProfile').mockResolvedValue(PROFILE);
    const save = vi
      .spyOn(businessApi, 'updateProfile')
      .mockResolvedValue({ ...PROFILE, displayName: 'Noor Downtown', version: 4 });
    renderPage('owner');

    const name = await screen.findByLabelText('Business name');
    expect(screen.getByText(/last updated by mona adel/i)).toBeInTheDocument();

    await user.clear(name);
    await user.type(name, 'Noor Downtown');
    await user.click(screen.getByRole('button', { name: 'Save details' }));

    await waitFor(() => {
      expect(save).toHaveBeenCalledWith(
        'ws-1',
        expect.objectContaining({ displayName: 'Noor Downtown', expectedVersion: 3 }),
      );
    });
    expect(await screen.findByText('Business details saved.')).toBeInTheDocument();
  });

  it('gives an Agent read-only values with no fields or save action', async () => {
    vi.spyOn(businessApi, 'getProfile').mockResolvedValue(PROFILE);
    renderPage('agent');

    expect(await screen.findByText('+201012345678')).toBeInTheDocument();
    expect(screen.getByText(/only owners and admins/i)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument();
  });

  it('shows localized field errors from API codes', async () => {
    const user = userEvent.setup();
    vi.spyOn(businessApi, 'getProfile').mockResolvedValue(PROFILE);
    vi.spyOn(businessApi, 'updateProfile').mockRejectedValue(
      new ApiClientError(400, {
        code: AuthErrorCode.ValidationError,
        message: 'Request validation failed.',
        details: { publicPhone: ['INVALID_PHONE'] },
      }),
    );
    renderPage('owner');

    await user.click(await screen.findByRole('button', { name: 'Save details' }));

    expect(await screen.findByText(/enter a valid phone number/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Phone number')).toHaveAttribute('aria-invalid', 'true');
  });

  it('explains a stale save and reloads the latest version on request', async () => {
    const user = userEvent.setup();
    const load = vi.spyOn(businessApi, 'getProfile').mockResolvedValue(PROFILE);
    vi.spyOn(businessApi, 'updateProfile').mockRejectedValue(
      new ApiClientError(409, {
        code: AuthErrorCode.BusinessProfileVersionConflict,
        message: 'Stale.',
      }),
    );
    renderPage('owner');

    await user.click(await screen.findByRole('button', { name: 'Save details' }));
    expect(await screen.findByText(/changed since you opened it/i)).toBeInTheDocument();

    load.mockResolvedValue({ ...PROFILE, displayName: 'Latest Name', version: 9 });
    await user.click(screen.getByRole('button', { name: 'Load latest version' }));

    expect(await screen.findByDisplayValue('Latest Name')).toBeInTheDocument();
    expect(screen.queryByText(/changed since you opened it/i)).not.toBeInTheDocument();
  });

  it('shows overlap errors on the affected day', async () => {
    const user = userEvent.setup();
    vi.spyOn(businessApi, 'getProfile').mockResolvedValue(PROFILE);
    const save = vi.spyOn(businessApi, 'updateHours').mockRejectedValue(
      new ApiClientError(400, {
        code: AuthErrorCode.ValidationError,
        message: 'Request validation failed.',
        details: { 'hours.sun': ['RANGE_OVERLAP'] },
      }),
    );
    renderPage('owner');

    await user.click(await screen.findByRole('tab', { name: 'Working hours' }));
    await user.click(await screen.findByRole('button', { name: 'Save hours' }));

    expect(save).toHaveBeenCalledWith('ws-1', { expectedHoursVersion: 2, hours: HOURS });
    expect(await screen.findByText('These two periods overlap.')).toBeInTheDocument();
  });

  it('offers a retry when loading fails', async () => {
    const user = userEvent.setup();
    const load = vi.spyOn(businessApi, 'getProfile').mockRejectedValueOnce(new Error('offline'));
    renderPage('owner');

    expect(await screen.findByText(/could not load the business profile/i)).toBeInTheDocument();

    load.mockResolvedValue(PROFILE);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Business name')).toBeInTheDocument();
  });

  it('splits editing into sections and brings forward the section with an error', async () => {
    const user = userEvent.setup();
    vi.spyOn(businessApi, 'getProfile').mockResolvedValue(PROFILE);
    const save = vi.spyOn(businessApi, 'updateProfile');
    renderPage('owner');

    await screen.findByLabelText('Business name');
    expect(screen.queryByLabelText('Business email')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    const email = await screen.findByLabelText('Business email');
    await user.type(email, 'hello@clinic');
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await user.click(screen.getByRole('button', { name: 'Save details' }));

    expect(save).not.toHaveBeenCalled();
    expect(await screen.findByLabelText('Business email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('tab', { name: /Contact.*needs attention/ })).toBeInTheDocument();
  });
});
