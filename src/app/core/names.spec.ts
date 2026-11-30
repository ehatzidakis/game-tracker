import { TestBed } from '@angular/core/testing';
import { NAMES_KEY, NamesService } from './names';

describe('the Game names switch', () => {
  const service = () => {
    TestBed.resetTestingModule();
    return TestBed.inject(NamesService);
  };
  beforeEach(() => localStorage.removeItem(NAMES_KEY));
  afterEach(() => localStorage.removeItem(NAMES_KEY));

  it('shows names unless turned off', () => {
    expect(service().shown()).toBe(true);
  });

  it('is kept on this device', () => {
    service().set(false);
    expect(service().shown()).toBe(false);
    service().set(true);
    expect(service().shown()).toBe(true);
  });

  it('shows names when what was saved makes no sense', () => {
    localStorage.setItem(NAMES_KEY, 'maybe');
    expect(service().shown()).toBe(true);
  });

  it('shows names when storage is blocked', () => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error('blocked');
    };
    try {
      expect(service().shown()).toBe(true);
    } finally {
      Storage.prototype.getItem = original;
    }
  });
});
