/**
 * Pure helpers for the Timer and Schedule events (Stories 7 and 8).
 * No React, no BPMN library: these only work on strings.
 */

// P[nY][nM][nW][nD][T[nH][nM][nS]], where n may be decimal ("PT1.5H").
// At least one component must be present, and a "T" must be followed by a time component.
const NUMBER = String.raw`\d+(?:[.,]\d+)?`;
const ISO_DURATION_PATTERN = new RegExp(
  `^P(?=\\d|T\\d)(?:(${NUMBER})Y)?(?:(${NUMBER})M)?(?:(${NUMBER})W)?(?:(${NUMBER})D)?` +
    `(?:T(?=\\d)(?:(${NUMBER})H)?(?:(${NUMBER})M)?(?:(${NUMBER})S)?)?$`,
);

export function isValidIsoDuration(value: string): boolean {
  return ISO_DURATION_PATTERN.test(value.trim());
}

/** Unit names in the same order as the capture groups of ISO_DURATION_PATTERN. */
const DURATION_UNIT_NAMES = ['year', 'month', 'week', 'day', 'hour', 'minute', 'second'];

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Human-readable preview for an ISO 8601 duration (R7.2), for example
 * `PT5M` -> "5 minutes" and `P1DT1H30M` -> "1 day 1 hour 30 minutes".
 * Returns null when the value is not a valid duration.
 */
export function describeIsoDuration(value: string): string | null {
  const match = ISO_DURATION_PATTERN.exec(value.trim());
  if (!match) return null;

  const amounts = match
    .slice(1, 8)
    .map((part) => (part === undefined ? 0 : Number(part.replace(',', '.'))));
  const parts: string[] = [];
  amounts.forEach((amount, index) => {
    if (amount === 0) return;
    const unit = DURATION_UNIT_NAMES[index];
    parts.push(`${amount} ${amount === 1 ? unit : `${unit}s`}`);
  });

  return parts.length > 0 ? parts.join(' ') : '0 seconds';
}

/**
 * Converts a `datetime-local` value (`YYYY-MM-DDTHH:mm`, local time) into ISO 8601 with
 * the local time-zone offset, for example `2026-12-31T09:00:00+02:00` (R8.2).
 * Returns null for empty or invalid input.
 */
export function localInputToIsoWithOffset(localValue: string): string | null {
  if (!localValue) return null;
  const date = new Date(localValue);
  if (Number.isNaN(date.getTime())) return null;

  // getTimezoneOffset is minutes behind UTC, so the sign is inverted.
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMinutes);

  return (
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}` +
    `${sign}${pad2(Math.floor(absOffset / 60))}:${pad2(absOffset % 60)}`
  );
}

/** Converts a stored ISO 8601 date-time into a `datetime-local` value in local time. */
export function isoToLocalInput(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  return (
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  );
}

/** True when the stored date-time is a valid instant earlier than `now` (R8.3). */
export function isPastDateTime(iso: string, now: Date = new Date()): boolean {
  if (!iso) return false;
  const time = new Date(iso).getTime();
  return !Number.isNaN(time) && time < now.getTime();
}
