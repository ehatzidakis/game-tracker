// Event alerts: a notification a chosen time before each of your gaming events starts (Settings →
// Event alerts). The job that sends them is runEventAlerts in jobs.ts, every 5 minutes.
import type { GamingEvent } from './models.js';

/** The choices in Settings: minutes before the start. */
export const EVENT_ALERT_CHOICES = [120, 60, 30, 15] as const;

/** What Settings picks when you turn event alerts on. */
export const DEFAULT_EVENT_ALERT_MINUTES = 60;

/** How long before the start the job looks for events: the longest choice, plus a run's slack. */
export const EVENT_ALERT_WINDOW_MS = (EVENT_ALERT_CHOICES[0] + 5) * 60_000;

/** A run can fire a few seconds before the minute it's set for. */
const EARLY_MS = 30_000;

export type AlertableEvent = Pick<GamingEvent, 'startsAt' | 'archived' | 'alertedFor'>;

/**
 * True when the event's alert should go out now: alerts are on, the event isn't archived, it
 * hasn't started, it's within the chosen time of starting, and this start time wasn't alerted yet.
 * A run that comes late still sends it, as long as the event hasn't started.
 */
export function eventAlertDue(
  event: AlertableEvent,
  minutesBefore: number | null | undefined,
  now: number,
): boolean {
  if (!minutesBefore || event.archived) return false;
  if (event.alertedFor === event.startsAt) return false;
  if (now >= event.startsAt) return false;
  return now >= event.startsAt - minutesBefore * 60_000 - EARLY_MS;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "State of Play starts in 1 hour": the time actually left, to the nearest 5 minutes past 10. */
export function eventAlertTitle(title: string, startsAt: number, now: number): string {
  let minutes = Math.max(1, Math.round((startsAt - now) / 60_000));
  if (minutes >= 10) minutes = Math.round(minutes / 5) * 5;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const left = [hours && plural(hours, 'hour'), rest && plural(rest, 'minute')]
    .filter(Boolean)
    .join(' ');
  return `${title} starts in ${left}`;
}

/** "Starts at 23:30 · Tap for details", in your time zone. */
export function eventAlertBody(startsAt: number, timezone: string): string {
  const time = new Date(startsAt).toLocaleTimeString('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
  });
  return `Starts at ${time} · Tap for details`;
}

/** "1 hour before", for the Settings picker. */
export function eventAlertLabel(minutes: number): string {
  return minutes >= 60
    ? `${plural(minutes / 60, 'hour')} before`
    : `${plural(minutes, 'minute')} before`;
}
