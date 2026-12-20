import { computed, effect, inject, Injectable, signal } from '@angular/core';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  type FirestoreError,
} from 'firebase/firestore';
import {
  syncChanged,
  syncedFields,
  syncUpdate,
  type IgdbSyncGame,
} from '../../../api/_lib/igdb-sync.js';
import {
  completedOn,
  DEFAULT_SETTINGS,
  normalizeGame,
  preorderArrived,
  type Completion,
  statusLabel,
  storeOf,
  type Status,
  type TrackedGame,
  type UserSettings,
} from '../../../api/_lib/models.js';
import { PLATFORMS, type PlatformKey } from '../../../api/_lib/platforms.js';
import { listsForPlatform } from '../../../api/_lib/psn-sync.js';
import { AddLookupsService } from './add-lookups';
import { AuthService } from './auth.service';
import { today } from './dates';
import { db } from './db';
import { ToastService } from './toast.service';

/** The fields you edit on a game. */
export type GameEdits = Partial<
  Pick<
    TrackedGame,
    | 'completion'
    | 'hoursPlayed'
    | 'rating'
    | 'notes'
    | 'notify'
    | 'myPlatform'
    | 'pricePaid'
    | 'boughtFrom'
    | 'artworkId'
    | 'backgroundId'
    | 'artworkFrame'
    | 'backgroundFrame'
    | 'orderedOn'
    | 'completedAt'
    | 'completedAtManual'
    | 'trophyGroupId'
    | 'trophyGroupList'
    | 'trophyGroupBy'
    | 'copy'
    | 'physical'
    | 'sold'
    | 'soldFor'
    | 'hltb'
    | 'psEdition'
  >
>;

/** The record written when a game is added to your library. */
export function newTrackedGame(
  game: IgdbSyncGame,
  status: Status,
  completion: Completion | null,
  parent: { id: number; name: string } | null,
  myPlatform: PlatformKey,
  now: number,
  extras: Pick<TrackedGame, 'psEdition'> = {},
): TrackedGame {
  return {
    igdbId: game.id,
    ...syncedFields(game, myPlatform, now),
    status,
    completion,
    myPlatform,
    hoursPlayed: null,
    rating: null,
    notes: '',
    notify: false,
    addedAt: now,
    purchasedAt: null,
    startedAt: null,
    shelvedAt: null,
    completedAt: null,
    updatedAt: now,
    ...(parent ? { parentId: parent.id, parentName: parent.name } : {}),
    ...(extras.psEdition ? { psEdition: extras.psEdition } : {}),
    ...statusStamps({ status: 'wishlist' } as TrackedGame, status, now),
  };
}

/** Your games and settings, kept live from Firestore (and its on-device cache). */
/**
 * A new platform for a game: its release date re-picked for it, and its trophy list for it shown
 * (a PS4 and a PS5 one, say) without waiting for the next PlayStation sync.
 */
export function platformEdits(
  game: TrackedGame,
  details: IgdbSyncGame,
  myPlatform: PlatformKey,
  now: number,
): Partial<TrackedGame> {
  const playstation = listsForPlatform(game.playstation, myPlatform);
  return {
    ...syncedFields(details, myPlatform, now),
    myPlatform,
    ...(playstation ? { playstation } : {}),
    updatedAt: now,
  };
}

@Injectable({ providedIn: 'root' })
export class LibraryService {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly lookups = inject(AddLookupsService);

  // null while the first snapshot is loading.
  private readonly gamesState = signal<TrackedGame[] | null>(null);
  private readonly settingsState = signal<UserSettings>(DEFAULT_SETTINGS);

  readonly games = computed(() => this.gamesState() ?? []);
  /** False until your games have been read once (so an empty library isn't mistaken for one). */
  readonly loaded = computed(() => this.gamesState() !== null);
  readonly loading = computed(() => this.gamesState() === null);
  readonly byId = computed(() => new Map(this.games().map((g) => [g.igdbId, g])));
  /** Stores you've bought from before, then common ones: suggestions in the purchase fields. */
  readonly stores = computed(() => {
    const used = this.games()
      .map((g) => storeOf(g))
      .filter((s): s is string => !!s);
    return [...new Set([...used, 'PlayStation Store', 'Amazon'])];
  });
  readonly settings = this.settingsState.asReadonly();
  readonly loadError = signal<string | null>(null);

  constructor() {
    effect((onCleanup) => {
      const user = this.auth.user();
      this.gamesState.set(null);
      this.settingsState.set(DEFAULT_SETTINGS);
      this.loadError.set(null);
      if (!user) return;

      const stopGames = onSnapshot(
        collection(db, 'users', user.uid, 'games'),
        (snap) => this.gamesState.set(snap.docs.map((d) => normalizeGame(d.data() as TrackedGame))),
        (error) => this.onLoadError(error),
      );
      const stopSettings = onSnapshot(
        doc(db, 'users', user.uid),
        (snap) => this.settingsState.set({ ...DEFAULT_SETTINGS, ...snap.data() }),
        (error) => this.onLoadError(error),
      );
      onCleanup(() => {
        stopGames();
        stopSettings();
      });
    });

    // Pre-orders that came out today move to the Backlog (the hourly job does it too).
    effect(() => {
      const day = today();
      for (const game of this.gamesState() ?? []) {
        if (preorderArrived(game, day)) this.setStatus(game, 'backlog');
      }
    });
  }

  /**
   * Adds a game from IGDB. Platform defaults to your default one (PS5) if the game is on it.
   * For DLC, pass the main game; it uses the main game's platform if you track it.
   */
  add(
    game: IgdbSyncGame,
    status: Status,
    completion: Completion | null = null,
    parent: { id: number; name: string } | null = null,
    extras: Pick<TrackedGame, 'psEdition'> = {},
  ): void {
    const now = Date.now();
    const myPlatform = (parent && this.byId().get(parent.id)?.myPlatform) ?? this.platformFor(game);
    const tracked = newTrackedGame(game, status, completion, parent, myPlatform, now, extras);
    const saved = setDoc(this.gameDoc(game.id), tracked);
    this.write(saved, addedTo(status));
    // Once it's saved (the sync reads it): its score, price and PlayStation data at once.
    saved.then(
      () => this.lookupAdded(tracked),
      () => undefined,
    );
  }

  /** A game just added gets its OpenCritic score, PS Store price and PlayStation sync now. */
  lookupAdded(game: Pick<TrackedGame, 'igdbId' | 'platforms' | 'status'>, synced = false): void {
    const settings = this.settings();
    this.lookups.run(game, { psnLinked: !!settings.psn, synced, lastSync: settings.psnSync });
  }

  /** For Completed, pass how far you got. Leaving the Backlog stops Playing. */
  setStatus(game: TrackedGame, status: Status, completion?: Completion): void {
    if (game.status === status) return;
    const now = Date.now();
    this.write(
      updateDoc(this.gameDoc(game.igdbId), {
        status,
        ...(completion ? { completion } : {}),
        ...(status !== 'backlog' && game.playing ? { playing: false } : {}),
        ...statusStamps(game, status, now),
        updatedAt: now,
      }),
    );
  }

  /** Marks a Backlog game as being played now, or not. (The caller keeps it to MAX_PLAYING.) */
  setPlaying(game: TrackedGame, playing: boolean): void {
    const now = Date.now();
    this.write(
      updateDoc(this.gameDoc(game.igdbId), {
        // Also settles games stored with the old "playing" status.
        status: 'backlog',
        playing,
        ...(playing
          ? { startedAt: game.startedAt ?? now, purchasedAt: game.purchasedAt ?? now }
          : {}),
        updatedAt: now,
      }),
    );
  }

  /**
   * Marks an upcoming game as pre-ordered, or undoes it (clearing the details). The status stays
   * as it is: a pre-ordered game usually stays on your Wishlist until it's out.
   */
  setPreordered(game: TrackedGame, preordered: boolean): void {
    this.write(
      updateDoc(this.gameDoc(game.igdbId), {
        ...(preordered ? { preordered: true } : NOT_PREORDERED),
        updatedAt: Date.now(),
      }),
    );
  }

  edit(game: TrackedGame, edits: GameEdits): void {
    this.write(updateDoc(this.gameDoc(game.igdbId), { ...edits, updatedAt: Date.now() }));
  }

  /**
   * Changes your platform and re-picks the release date and trophy list for it (platformEdits).
   * (Not a delay, so nothing is added to the game's date history.)
   */
  setPlatform(game: TrackedGame, details: IgdbSyncGame, myPlatform: PlatformKey): void {
    this.write(
      updateDoc(this.gameDoc(game.igdbId), platformEdits(game, details, myPlatform, Date.now())),
    );
  }

  /** Refreshes the IGDB copy (name, cover, release date) when the game screen loads newer data. */
  refresh(game: TrackedGame, details: IgdbSyncGame): void {
    const fresh = syncedFields(details, game.myPlatform);
    // A date that moved also saves the old one in the game's history.
    if (syncChanged(game, fresh))
      this.write(updateDoc(this.gameDoc(game.igdbId), { ...syncUpdate(game, fresh) }));
  }

  remove(game: TrackedGame): void {
    this.write(deleteDoc(this.gameDoc(game.igdbId)), `Removed ${game.name}`);
  }

  saveSettings(patch: Partial<UserSettings>): void {
    this.write(setDoc(this.userDoc(), patch, { merge: true }));
  }

  /** The secret key in your calendar link, created the first time it's needed. */
  calendarKey(reset = false): string {
    const existing = this.settings().calendarKey;
    if (existing && !reset) return existing;
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const key = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    this.saveSettings({ calendarKey: key });
    this.settingsState.update((s) => ({ ...s, calendarKey: key }));
    return key;
  }

  private platformFor(game: IgdbSyncGame): PlatformKey {
    const on = new Set((game.platforms ?? []).map((p) => (typeof p === 'number' ? p : p.id)));
    const preferred = this.settings().defaultPlatform;
    if (!on.size || on.has(PLATFORMS.find((p) => p.key === preferred)!.igdbId)) return preferred;
    return PLATFORMS.find((p) => on.has(p.igdbId))?.key ?? preferred;
  }

  private uid(): string {
    const user = this.auth.user();
    if (!user) throw new Error('Not signed in');
    return user.uid;
  }

  private userDoc() {
    return doc(db, 'users', this.uid());
  }

  private gameDoc(id: number) {
    return doc(db, 'users', this.uid(), 'games', String(id));
  }

  // Firestore updates the on-device copy (and the screen) right away and syncs in the
  // background, so writes aren't awaited: offline, the promise only settles once back online.
  private write(pending: Promise<void>, success?: string): void {
    if (success) this.toast.show(success);
    pending.catch((error: FirestoreError) =>
      this.toast.error(
        error.code === 'permission-denied'
          ? "Couldn't save: the database refused it (are the Firestore rules published?)"
          : "Couldn't save your change. Try again.",
        error,
      ),
    );
  }

  private onLoadError(error: FirestoreError): void {
    console.error(error);
    this.loadError.set(
      error.code === 'permission-denied'
        ? 'The database refused access. Publish the Firestore rules (see PLAN.md).'
        : "Couldn't load your library.",
    );
    this.gamesState.update((games) => games ?? []);
  }
}

/** The toast when a game is added: the list it went to (owned DLC too, since 2026-12-08). */
export function addedTo(status: Status): string {
  return `Added to ${statusLabel(status)}`;
}

/** Dates stamped when a game moves to a new status. Earlier stamps are kept. */
const NOT_PREORDERED = {
  preordered: false,
  pricePaid: null,
  boughtFrom: null,
  orderedOn: null,
  copy: null,
  physical: false,
};

export function statusStamps(
  game: Pick<TrackedGame, 'status' | 'purchasedAt' | 'startedAt' | 'playstation'>,
  status: Status,
  now: number,
): Partial<TrackedGame> {
  switch (status) {
    case 'backlog':
      return { purchasedAt: game.purchasedAt ?? now };
    case 'shelved':
      return { shelvedAt: now };
    case 'completed': {
      const completedAt = completedOn(game, now);
      // Completed again: a date you set the last time isn't this one's.
      return {
        completedAt,
        completedAtManual: false,
        purchasedAt: game.purchasedAt ?? completedAt,
      };
    }
    default:
      return {};
  }
}
