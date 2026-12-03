import type { PlatformDetails, PlatformVersion } from '../../core/igdb';
import { pricesFor } from '../../core/console-prices';
import { platformView } from './platform-view';

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 1000;
const version = (over: Partial<PlatformVersion>): PlatformVersion => ({
  id: 1,
  name: 'Initial version',
  hardware: [],
  dates: [],
  ...over,
});
const details = (versions: PlatformVersion[]): PlatformDetails => ({
  id: 167,
  name: 'PlayStation 5',
  line: 'Console · 9th generation · PlayStation',
  versions,
});

describe('platformView', () => {
  it('leaves everything out for a platform with nothing extra', () => {
    expect(platformView({ ...details([]), id: 6 }, null)).toEqual({
      releaseLine: null,
      regions: [],
      showPrices: false,
      versions: [],
    });
  });

  it('says when it came out in Europe, and lists Europe first among the regions', () => {
    const v = version({
      dates: [
        { region: 'North America', date: day('2020-11-12') },
        { region: 'Europe', date: day('2020-11-19') },
      ],
    });
    const pro = version({ id: 2, name: 'PlayStation 5 Pro' });
    const view = platformView(details([v, pro]), pricesFor(167));
    expect(view.releaseLine).toBe('Out in Europe 19 Nov 2020');
    expect(view.regions).toEqual([
      {
        version: 'Initial version',
        dates: [
          { region: 'Europe', text: '19 Nov 2020' },
          { region: 'North America', text: '12 Nov 2020' },
        ],
      },
    ]);
    expect(view.showPrices).toBe(true);
    expect(view.versions.map((x) => x.name)).toEqual(['Initial version', 'PlayStation 5 Pro']);
  });

  it('falls back to the worldwide date', () => {
    const v = version({ dates: [{ region: 'Worldwide', date: day('2017-03-03') }] });
    expect(platformView(details([v]), null).releaseLine).toBe('Out worldwide 3 Mar 2017');
  });
});
