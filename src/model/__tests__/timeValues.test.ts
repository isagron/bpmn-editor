import { describe, expect, it } from 'vitest';
import {
  describeIsoDuration,
  isPastDateTime,
  isValidIsoDuration,
  isoToLocalInput,
  localInputToIsoWithOffset,
} from '../timeValues';

describe('ISO 8601 durations (R7.1, R7.2, AC7.1)', () => {
  it.each(['PT5M', 'PT0S', 'P1D', 'P1DT2H30M', 'PT1.5H', 'P2W', 'P1Y2M'])('accepts %s', (value) => {
    expect(isValidIsoDuration(value)).toBe(true);
  });

  it.each(['', 'P', 'PT', 'P1DT', '5M', 'PT5', 'PT5X', 'P-1D', 'T5M'])('rejects %j', (value) => {
    expect(isValidIsoDuration(value)).toBe(false);
  });

  it('describes a duration in words', () => {
    expect(describeIsoDuration('PT5M')).toBe('5 minutes');
    expect(describeIsoDuration('PT1M')).toBe('1 minute');
    expect(describeIsoDuration('P1DT1H30M')).toBe('1 day 1 hour 30 minutes');
    expect(describeIsoDuration('PT0S')).toBe('0 seconds');
  });

  it('returns null for an invalid duration instead of a guess', () => {
    expect(describeIsoDuration('5 minutes')).toBeNull();
  });
});

describe('date-time values (R8.2, R8.3)', () => {
  it('turns a local input into ISO 8601 with an offset that points at the same instant', () => {
    const iso = localInputToIsoWithOffset('2026-12-31T09:00');
    expect(iso).toMatch(/^2026-12-31T09:00:00[+-]\d{2}:\d{2}$/);
    expect(new Date(iso as string).getTime()).toBe(new Date('2026-12-31T09:00').getTime());
  });

  it('returns null for an empty or invalid local input', () => {
    expect(localInputToIsoWithOffset('')).toBeNull();
    expect(localInputToIsoWithOffset('not a date')).toBeNull();
  });

  it('converts a stored value back to the local input it came from', () => {
    const iso = localInputToIsoWithOffset('2027-03-14T16:45');
    expect(isoToLocalInput(iso as string)).toBe('2027-03-14T16:45');
    expect(isoToLocalInput('')).toBe('');
  });

  it('flags only valid date-times that are already in the past', () => {
    const now = new Date('2026-06-01T12:00:00Z');
    expect(isPastDateTime('2026-05-31T12:00:00Z', now)).toBe(true);
    expect(isPastDateTime('2026-06-02T12:00:00Z', now)).toBe(false);
    expect(isPastDateTime('', now)).toBe(false);
    expect(isPastDateTime('garbage', now)).toBe(false);
  });
});
