export type WorkbenchThemeId = 'nier' | 'light' | 'dark';

export interface WorkbenchUiSettings {
  theme: WorkbenchThemeId;
}

export const UI_SETTINGS_STORAGE_KEY = 'cthulhu_abyss_ui_settings_v1';

export const DEFAULT_UI_SETTINGS: WorkbenchUiSettings = {
  theme: 'nier',
};

export function loadUiSettings(): WorkbenchUiSettings {
  if (typeof window === 'undefined') return DEFAULT_UI_SETTINGS;
  try {
    const raw = window.localStorage.getItem(UI_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_UI_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<WorkbenchUiSettings>;
    const theme: WorkbenchThemeId =
      parsed.theme === 'light' || parsed.theme === 'nier' || parsed.theme === 'dark'
        ? parsed.theme
        : DEFAULT_UI_SETTINGS.theme;
    return { theme };
  } catch {
    return DEFAULT_UI_SETTINGS;
  }
}

export function saveUiSettings(settings: WorkbenchUiSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UI_SETTINGS_STORAGE_KEY, JSON.stringify({ theme: settings.theme }));
  } catch {
    // Ignore storage quota / privacy errors cleanly
  }
}

export function applyThemeToDocument(theme: WorkbenchThemeId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
}
