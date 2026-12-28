import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  isValidThemeMode,
  readStoredThemeMode,
  resolveThemeMode,
} from '../../src/context/ThemeContext';

const ROOT = path.resolve(__dirname, '../..');

function read(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Three-mode theme system (light / dark / system)', () => {
  it('validates allowed theme modes', () => {
    expect(isValidThemeMode('light')).toBe(true);
    expect(isValidThemeMode('dark')).toBe(true);
    expect(isValidThemeMode('system')).toBe(true);
    expect(isValidThemeMode('midnight')).toBe(false);
    expect(isValidThemeMode(null)).toBe(false);
    expect(isValidThemeMode(undefined)).toBe(false);
  });

  it('reads stored theme mode safely with system fallback', () => {
    expect(readStoredThemeMode({ getItem: () => 'dark' })).toBe('dark');
    expect(readStoredThemeMode({ getItem: () => 'light' })).toBe('light');
    expect(readStoredThemeMode({ getItem: () => 'system' })).toBe('system');
    expect(readStoredThemeMode({ getItem: () => 'invalid' })).toBe('system');
    expect(readStoredThemeMode({ getItem: () => null })).toBe('system');
    expect(
      readStoredThemeMode({
        getItem: () => {
          throw new Error('blocked');
        },
      })
    ).toBe('system');
  });

  it('resolves manual overrides and OS appearance in system mode', () => {
    expect(resolveThemeMode('light', true)).toBe('light');
    expect(resolveThemeMode('light', false)).toBe('light');
    expect(resolveThemeMode('dark', true)).toBe('dark');
    expect(resolveThemeMode('dark', false)).toBe('dark');
    expect(resolveThemeMode('system', true)).toBe('dark');
    expect(resolveThemeMode('system', false)).toBe('light');
  });

  it('applies resolved theme class, data attributes, color-scheme, and theme-color meta', () => {
    const classSet = new Set<string>();
    const metaAttrs = new Map<string, string>();
    const mockRoot = {
      classList: {
        add: (c: string) => classSet.add(c),
        remove: (c: string) => classSet.delete(c),
      },
      dataset: {} as Record<string, string>,
      style: { colorScheme: '' },
    };
    const mockMeta = {
      setAttribute: (k: string, v: string) => metaAttrs.set(k, v),
    };
    const mockDoc = {
      documentElement: mockRoot,
      getElementById: (id: string) => (id === 'smartcare-theme-color' ? mockMeta : null),
      querySelector: () => null,
    } as unknown as Document;

    applyThemeToDocument('system', 'dark', mockDoc);
    expect(classSet.has('dark')).toBe(true);
    expect(mockRoot.dataset.theme).toBe('dark');
    expect(mockRoot.dataset.themeMode).toBe('system');
    expect(mockRoot.style.colorScheme).toBe('dark');
    expect(metaAttrs.get('content')).toBe('#0f172a');

    applyThemeToDocument('light', 'light', mockDoc);
    expect(classSet.has('dark')).toBe(false);
    expect(mockRoot.dataset.theme).toBe('light');
    expect(mockRoot.dataset.themeMode).toBe('light');
    expect(mockRoot.style.colorScheme).toBe('light');
    expect(metaAttrs.get('content')).toBe('#f8fafc');
  });

  it('keeps synchronous anti-flash bootstrap aligned with THEME_STORAGE_KEY in index.html', () => {
    const html = read('index.html');
    expect(html).toContain(`var key = '${THEME_STORAGE_KEY}'`);
    expect(html).toContain('prefers-color-scheme: dark');
    expect(html).toContain('smartcare-theme-color');
  });

  it('wires 3-mode selector across all entry points and settings', () => {
    const prefs = read('src/components/settings/PreferencesTab.tsx');
    expect(prefs).toContain("defaultTheme: 'light'");
    expect(prefs).toContain("defaultTheme: 'dark'");
    expect(prefs).toContain("defaultTheme: 'system'");

    for (const file of [
      'src/components/layout/Topbar.tsx',
      'src/components/patientPortal/PatientPortalShell.tsx',
      'src/components/patientPortal/PatientAccessGateScreen.tsx',
      'src/components/auth/AuthScreen.tsx',
      'src/components/auth/AccessPendingScreen.tsx',
    ]) {
      expect(read(file), file).toContain('ThemeModeButton');
    }

    expect(read('src/locales/en.ts')).toContain("systemMode: 'System Mode'");
    expect(read('src/locales/hi.ts')).toContain('systemMode:');
    expect(read('public/offline.html')).toContain('prefers-color-scheme: light');
  });

  it('guards DataContext startup sync from clobbering an explicit local theme choice', () => {
    const dataCtx = read('src/context/DataContext.tsx');
    expect(dataCtx).toContain(`localStorage.getItem('${THEME_STORAGE_KEY}')`);
    expect(dataCtx).toContain('else if (!hasLocalTheme)');
  });
});
