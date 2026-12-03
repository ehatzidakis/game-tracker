import {
  coverUrl,
  logoUrl,
  type CharacterSummary,
  type EngineSummary,
  type PlatformSummary,
  type Tag,
} from '../../core/igdb';

/** The More kinds listed as plain rows (series have their own, with a game count). */
export type OtherKind = 'platforms' | 'characters' | 'engines' | 'genres' | 'themes' | 'keywords';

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
