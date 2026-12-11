import {
  coverUrl,
  logoUrl,
  type CharacterSummary,
  type EngineSummary,
  type EventSummary,
  type AlsoFound,
  type LibraryItem,
  type PlatformSummary,
  type Tag,
} from '../../core/igdb';
import { MORE_KINDS, SEARCH_KINDS } from './search-state';

/** The More kinds listed as plain rows (series have their own, with a game count). */
export type OtherKind = 'platforms' | 'characters' | 'engines' | 'genres' | 'themes' | 'keywords';
/** The kinds with a start list from your library. */
export type LibraryKind =
  'companies' | 'franchises' | 'series' | 'engines' | 'keywords' | 'characters';
/** Every kind a plain row can be (it picks the icon shown when there's no picture). */
export type RowKind = OtherKind | LibraryKind;

/** A platform, character, engine, genre, theme or keyword as a Search row. */
export interface OtherRow {
  id: number;
  name: string;
  line: string;
  /** The picture: a logo is shown whole on white, a mug shot cropped; none shows the kind's icon. */
  image: { url: string; fit: 'logo' | 'mug' } | null;
  link: (string | number)[];
}

export function platformRow(p: PlatformSummary): OtherRow {
  return {
    id: p.id,
    name: p.name,
    line: p.line,
    image: p.logoId ? { url: logoUrl(p.logoId), fit: 'logo' } : null,
    link: ['/platform', p.id],
  };
}

export function characterRow(c: CharacterSummary): OtherRow {
  return {
    id: c.id,
    name: c.name,
    line: `${c.count} ${c.count === 1 ? 'game' : 'games'}`,
    image: c.imageId ? { url: coverUrl(c.imageId, 'cover_small'), fit: 'mug' } : null,
    link: ['/character', c.id],
  };
}

export function engineRow(e: EngineSummary): OtherRow {
  return {
    id: e.id,
    name: e.name,
    line: e.companies.join(', '),
    image: e.logoId ? { url: logoUrl(e.logoId), fit: 'logo' } : null,
    link: ['/engine', e.id],
  };
}

const TAG_PAGE = { genres: '/genre', themes: '/theme', keywords: '/keyword' } as const;

/** A genre, theme or keyword: its name and the kind's icon, opening its page of games. */
export function tagRow(kind: 'genres' | 'themes' | 'keywords', tag: Tag): OtherRow {
  return { id: tag.id, name: tag.name, line: '', image: null, link: [TAG_PAGE[kind], tag.id] };
}

const LIBRARY_PAGE: Record<LibraryKind, string> = {
  companies: '/company',
  franchises: '/franchise',
  series: '/series',
  engines: '/engine',
  keywords: '/keyword',
  characters: '/character',
};

/** A company, franchise, series, engine, keyword or character from your library: "8 of your games". */
export function libraryRow(kind: LibraryKind, item: LibraryItem): OtherRow {
  return {
    id: item.id,
    name: item.name,
    line: `${item.count} of your games`,
    image: !item.logoId
      ? null
      : kind === 'characters'
        ? { url: coverUrl(item.logoId, 'cover_small'), fit: 'mug' }
        : { url: logoUrl(item.logoId), fit: 'logo' },
    link: [LIBRARY_PAGE[kind], item.id],
  };
}

/** Tabs that list at most 500 (IGDB's limit for one request); Events pages on. */
const LISTS_UP_TO = 500;

/** "Companies 2", "Keywords 500+". */
export function alsoFoundText(found: AlsoFound): string {
  const label = [...SEARCH_KINDS, ...MORE_KINDS].find((k) => k.kind === found.kind)!.label;
  const capped = found.kind !== 'events' && found.count > LISTS_UP_TO;
  return `${label} ${capped ? `${LISTS_UP_TO}+` : found.count}`;
}

const EVENT_DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** Events without a date (some award shows) after the dated ones; IGDB's order otherwise. */
export function datedFirst<T extends Pick<EventSummary, 'startsAt'>>(events: readonly T[]): T[] {
  return [...events].sort((a, b) => Number(a.startsAt === null) - Number(b.startsAt === null));
}

/** Under an event found by Search: "3 Sep 2026", or "No date". */
export function eventDateLine(event: Pick<EventSummary, 'startsAt'>): string {
  return event.startsAt === null ? 'No date' : EVENT_DATE.format(event.startsAt);
}
