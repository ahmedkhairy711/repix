import type { BusinessProfileDto, WeeklyHours } from '@repix/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { timeSlots } from '@/components/ui/time-select';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { businessApi } from './business-api';
import { WorkingHoursCard } from './working-hours-card';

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
  publicPhone: null,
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
  lastUpdatedByName: null,
  lastUpdatedAt: '2026-11-01T10:00:00.000Z',
};

function renderCard(): void {
  render(
    <LocaleProvider initialLocale="en">
      <WorkingHoursCard
        profile={PROFILE}
        canEdit
        onSaved={vi.fn<(profile: BusinessProfileDto) => void>()}
        onConflict={vi.fn<() => void>()}
        onInsufficientRole={vi.fn<() => void>()}
      />
    </LocaleProvider>,
  );
}

function mockSave() {
  return vi.spyOn(businessApi, 'updateHours').mockResolvedValue(PROFILE);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('timeSlots', () => {
  it('lists every half hour and keeps an off-step value', () => {
    expect(timeSlots('10:00')).toHaveLength(48);
    const slots = timeSlots('10:15');
    expect(slots).toHaveLength(49);
    expect(slots.indexOf('10:15')).toBe(slots.indexOf('10:00') + 1);
  });
});

describe('WorkingHoursCard', () => {
  it('shows a switch per day and opens a closed day with default hours', async () => {
    const user = userEvent.setup();
    const save = mockSave();
    renderCard();

    const monday = screen.getByRole('switch', { name: 'Open on Monday' });
    expect(monday).toHaveAttribute('aria-checked', 'false');
    await user.click(monday);
    expect(monday).toHaveAttribute('aria-checked', 'true');
    expect(
      screen.getByRole('combobox', { name: 'Monday opening time, period 1' }),
    ).toHaveTextContent('10:00 AM');

    await user.click(screen.getByRole('button', { name: 'Save hours' }));
    expect(save).toHaveBeenCalledWith('ws-1', {
      expectedHoursVersion: 2,
      hours: { ...HOURS, mon: { mode: 'ranges', ranges: [{ open: '10:00', close: '18:00' }] } },
    });
  });

  it('picks a time from the list', async () => {
    const user = userEvent.setup();
    const save = mockSave();
    renderCard();

    await user.click(screen.getByRole('combobox', { name: 'Sunday closing time, period 1' }));
    await user.click(screen.getByRole('option', { name: '4:30 PM' }));
    await user.click(screen.getByRole('button', { name: 'Save hours' }));

    expect(save.mock.calls[0]?.[1].hours.sun).toEqual({
      mode: 'ranges',
      ranges: [{ open: '10:00', close: '16:30' }],
    });
  });

  it('restores the periods after closing and reopening a day', async () => {
    const user = userEvent.setup();
    renderCard();

    const sunday = screen.getByRole('switch', { name: 'Open on Sunday' });
    await user.click(sunday);
    expect(
      screen.queryByRole('combobox', { name: 'Sunday closing time, period 1' }),
    ).not.toBeInTheDocument();
    await user.click(sunday);
    expect(
      screen.getByRole('combobox', { name: 'Sunday closing time, period 1' }),
    ).toHaveTextContent('2:00 PM');
  });

  it('toggles 24 hours and copies a day to every day', async () => {
    const user = userEvent.setup();
    const save = mockSave();
    renderCard();

    const allDay = screen.getByRole('button', { name: 'Open 24 hours on Saturday' });
    expect(allDay).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Copy Sunday hours to all days' }));
    expect(screen.getByText('Sunday hours copied to every day. Save to keep them.')).toBeVisible();
    expect(screen.getByRole('switch', { name: 'Open on Monday' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Save hours' }));
    const saved = save.mock.calls[0]?.[1].hours;
    expect(Object.values(saved ?? {})).toEqual(Array(7).fill(HOURS.sun));
  });

  it('adds and removes a second period', async () => {
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Add second period Sunday' }));
    expect(
      screen.getByRole('combobox', { name: 'Sunday opening time, period 2' }),
    ).toHaveTextContent('7:00 PM');
    await user.click(screen.getByRole('button', { name: 'Remove second period for Sunday' }));
    expect(
      screen.queryByRole('combobox', { name: 'Sunday opening time, period 2' }),
    ).not.toBeInTheDocument();
  });
});
