import { describe, expect, it } from 'vitest';
import { catchEventSummary, isCatchEventType } from '../catchEventSummary';

describe('catch event summary line on the canvas', () => {
  it('shows the duration of a timer in words', () => {
    expect(catchEventSummary('timerEvent', { duration: 'PT5M' })).toBe('5 minutes');
  });

  it('asks for a duration when the timer value is missing or invalid', () => {
    expect(catchEventSummary('timerEvent', { duration: 'five' })).toBe('Set a duration');
    expect(catchEventSummary('timerEvent', {})).toBe('Set a duration');
  });

  it('asks for a date when the schedule has none', () => {
    expect(catchEventSummary('scheduleEvent', { dateTime: '' })).toBe('Set a date');
    expect(catchEventSummary('scheduleEvent', { dateTime: 'nonsense' })).toBe('Set a date');
  });

  it('shows the message name, or asks for one', () => {
    expect(catchEventSummary('messageEvent', { messageName: 'order.received' })).toBe('order.received');
    expect(catchEventSummary('messageEvent', { messageName: '  ' })).toBe('Set a message name');
  });

  it('recognises only the three catch event types', () => {
    expect(isCatchEventType('timerEvent')).toBe(true);
    expect(isCatchEventType('scheduleEvent')).toBe(true);
    expect(isCatchEventType('messageEvent')).toBe(true);
    expect(isCatchEventType('startEvent')).toBe(false);
    expect(isCatchEventType(undefined)).toBe(false);
  });
});
