export const DEFAULT_WORKSPACE_TIMEZONE = 'Africa/Cairo';

const CURATED_TIMEZONES: readonly string[] = [
  'Africa/Cairo',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Asia/Kuwait',
  'Asia/Qatar',
  'Asia/Amman',
  'Africa/Casablanca',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'UTC',
];

export function getTimezoneOptions(): string[] {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && !CURATED_TIMEZONES.includes(resolved)) {
      return [DEFAULT_WORKSPACE_TIMEZONE, resolved, ...CURATED_TIMEZONES.slice(1)];
    }
  } catch {
    // Ignore Intl resolution errors in restricted environments.
  }
  return [...CURATED_TIMEZONES];
}
