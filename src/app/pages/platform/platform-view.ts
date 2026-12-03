import type { ConsolePrices } from '../../core/console-prices';
import { europeanRelease, type PlatformDetails, type PlatformVersion } from '../../core/igdb';

const DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "19 Nov 2020", from IGDB's unix seconds. */
export function platformDate(seconds: number): string {
  return DATE.format(new Date(seconds * 1000));
}

export interface PlatformView {
  /** "Out in Europe 19 Nov 2020" (else the worldwide date), or null when IGDB has neither. */
  releaseLine: string | null;
  /** Each version's release dates, Europe first, then IGDB's order (versions without dates left out). */
  regions: { version: string; dates: { region: string; text: string }[] }[];
  /** Whether the price table has this platform. */
  showPrices: boolean;
  versions: PlatformVersion[];
}

/** What the platform page shows, from IGDB's details and the price table. */
export function platformView(details: PlatformDetails, prices: ConsolePrices | null): PlatformView {
  const released = europeanRelease(details.versions);
  const inEurope = details.versions.some((v) => v.dates.some((d) => d.region === 'Europe'));
  const releaseLine =
    released === null
      ? null
      : `${inEurope ? 'Out in Europe' : 'Out worldwide'} ${platformDate(released)}`;
  const regions = details.versions
    .filter((v) => v.dates.length)
    .map((v) => ({
      version: v.name,
      dates: [
        ...v.dates.filter((d) => d.region === 'Europe'),
        ...v.dates.filter((d) => d.region !== 'Europe'),
      ].map((d) => ({ region: d.region, text: platformDate(d.date) })),
    }));
  return { releaseLine, regions, showPrices: prices !== null, versions: details.versions };
}
