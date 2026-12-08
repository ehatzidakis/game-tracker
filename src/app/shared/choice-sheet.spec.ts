import { TestBed } from '@angular/core/testing';
import { ChoiceSheet } from './choice-sheet';

describe('ChoiceSheet', () => {
  it('asks how far you got in a DLC without Platinum', async () => {
    const sheet = TestBed.inject(ChoiceSheet);
    const added = sheet.addTo('Revelations', 'backlog', true);
    sheet.finish('completed');
    await Promise.resolve();
    expect(sheet.request()!.choices.map((c) => c.key)).toEqual(['main', 'main_sides']);
    sheet.finish('main_sides');
    expect(await added).toEqual({ status: 'completed', completion: 'main_sides' });
  });

  it('still offers Platinum for a game', async () => {
    const sheet = TestBed.inject(ChoiceSheet);
    void sheet.addTo('Doom', 'backlog');
    sheet.finish('completed');
    await Promise.resolve();
    expect(sheet.request()!.choices.map((c) => c.key)).toContain('platinum');
  });
});
