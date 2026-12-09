import {
  EVENT_ALERT_CHOICES,
  eventAlertBody,
  eventAlertDue,
  eventAlertLabel,
  eventAlertTitle,
  type AlertableEvent,
} from '../../../api/_lib/event-alerts.js';

const MIN = 60_000;
// 2026-12-10 21:30 UTC, 23:30 in Athens.
const START = Date.parse('2026-12-10T21:30:00Z');

const event = (over: Partial<AlertableEvent> = {}): AlertableEvent => ({
  startsAt: START,
  archived: false,
  alertedFor: null,
  ...over,
});

describe('eventAlertDue', () => {
  it('is due from the chosen time before the start', () => {
    expect(eventAlertDue(event(), 60, START - 61 * MIN)).toBe(false);
    expect(eventAlertDue(event(), 60, START - 60 * MIN)).toBe(true);
    expect(eventAlertDue(event(), 15, START - 16 * MIN)).toBe(false);
    expect(eventAlertDue(event(), 15, START - 15 * MIN)).toBe(true);
  });

  it('allows a run a few seconds early', () => {
    expect(eventAlertDue(event(), 60, START - 60 * MIN - 20_000)).toBe(true);
  });

  it('is still due when the run comes late, until the event starts', () => {
    expect(eventAlertDue(event(), 120, START - 10 * MIN)).toBe(true);
    expect(eventAlertDue(event(), 120, START)).toBe(false);
    expect(eventAlertDue(event(), 120, START + MIN)).toBe(false);
  });

  it('is never due with event alerts off', () => {
    expect(eventAlertDue(event(), null, START - 5 * MIN)).toBe(false);
    expect(eventAlertDue(event(), undefined, START - 5 * MIN)).toBe(false);
  });

  it('skips archived events', () => {
    expect(eventAlertDue(event({ archived: true }), 60, START - 30 * MIN)).toBe(false);
  });

  it('sends once per start time, and again if the time moved', () => {
    expect(eventAlertDue(event({ alertedFor: START }), 60, START - 30 * MIN)).toBe(false);
    const moved = START + 30 * MIN;
    expect(eventAlertDue(event({ startsAt: moved, alertedFor: START }), 60, moved - 60 * MIN)).toBe(
      true,
    );
  });
});

describe('eventAlertTitle', () => {
  it('says how long is left', () => {
    expect(eventAlertTitle('State of Play', START, START - 120 * MIN)).toBe(
      'State of Play starts in 2 hours',
    );
    expect(eventAlertTitle('State of Play', START, START - 60 * MIN)).toBe(
      'State of Play starts in 1 hour',
    );
    expect(eventAlertTitle('State of Play', START, START - 30 * MIN)).toBe(
      'State of Play starts in 30 minutes',
    );
    expect(eventAlertTitle('State of Play', START, START - 15 * MIN)).toBe(
      'State of Play starts in 15 minutes',
    );
  });

  it('rounds a run that came a little early or late', () => {
    expect(eventAlertTitle('X', START, START - 60 * MIN - 20_000)).toBe('X starts in 1 hour');
    expect(eventAlertTitle('X', START, START - 58 * MIN)).toBe('X starts in 1 hour');
    expect(eventAlertTitle('X', START, START - 14 * MIN - 50_000)).toBe('X starts in 15 minutes');
  });

  it('counts the real time left after a late run', () => {
    expect(eventAlertTitle('X', START, START - 85 * MIN)).toBe('X starts in 1 hour 25 minutes');
    expect(eventAlertTitle('X', START, START - 3 * MIN)).toBe('X starts in 3 minutes');
    expect(eventAlertTitle('X', START, START - 40_000)).toBe('X starts in 1 minute');
  });
});

describe('eventAlertBody', () => {
  it('gives the start time in your time zone', () => {
    expect(eventAlertBody(START, 'Europe/Athens')).toBe('Starts at 23:30 · Tap for details');
    expect(eventAlertBody(START, 'Europe/London')).toBe('Starts at 21:30 · Tap for details');
  });
});

describe('eventAlertLabel', () => {
  it('names each choice', () => {
    expect(EVENT_ALERT_CHOICES.map(eventAlertLabel)).toEqual([
      '2 hours before',
      '1 hour before',
      '30 minutes before',
      '15 minutes before',
    ]);
  });
});
