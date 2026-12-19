export type SettingsTab = 'alerts' | 'sync' | 'personalize' | 'account';

export const SETTINGS_TABS: readonly { key: SettingsTab; label: string }[] = [
  { key: 'alerts', label: 'Alerts' },
  { key: 'sync', label: 'Sync' },
  { key: 'personalize', label: 'Personalize' },
  { key: 'account', label: 'Account' },
];

/** The tab you're on, kept while the app is open (so coming back from Theme keeps it). */
let remembered: SettingsTab = 'alerts';

export function rememberSettingsTab(tab: SettingsTab): void {
  remembered = tab;
}

export function rememberedSettingsTab(): SettingsTab {
  return remembered;
}

export function forgetSettingsTab(): void {
  remembered = 'alerts';
}
