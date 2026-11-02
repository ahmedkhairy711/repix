import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { hasChosenLocale, LocaleProvider, useLocale } from './locale-provider';

function Probe() {
  const { locale, setLocale, toggleLocale } = useLocale();
  return (
    <>
      <output>{locale}</output>
      <button type="button" onClick={toggleLocale}>
        toggle
      </button>
      <button type="button" onClick={() => setLocale('ar')}>
        default
      </button>
    </>
  );
}

afterEach(() => window.localStorage.clear());

describe('LocaleProvider', () => {
  it('remembers an explicit switch but not an applied default', () => {
    render(
      <LocaleProvider initialLocale="en">
        <Probe />
      </LocaleProvider>,
    );
    act(() => screen.getByRole('button', { name: 'default' }).click());
    expect(screen.getByRole('status')).toHaveTextContent('ar');
    expect(hasChosenLocale()).toBe(false);

    act(() => screen.getByRole('button', { name: 'toggle' }).click());
    expect(screen.getByRole('status')).toHaveTextContent('en');
    expect(hasChosenLocale()).toBe(true);
  });

  it('starts from the remembered choice', () => {
    window.localStorage.setItem('repix_locale', 'en');
    render(
      <LocaleProvider initialLocale="ar">
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('en');
  });
});
