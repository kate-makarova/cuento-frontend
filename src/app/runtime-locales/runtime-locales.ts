import { registerLocaleData } from '@angular/common';
import { loadTranslations } from '@angular/localize';
import { environment } from '../../environments/environment';

// A language the forum has installed. The backend lists them in /api/locale/runtime.js and serves each
// one's strings from /api/locale/translations/<code>, so adding a language needs no frontend build.
export interface RuntimeLocale {
  code: string;
  langPrefixes: string[];
  // Key into the bundled Angular locale data (dates, numbers); absent = English formatting.
  angularLocale?: string;
}

declare global {
  interface Window {
    // Set by /api/locale/runtime.js, which index.html loads before the app starts.
    __cuentoLocales?: unknown;
  }
}

// The language the templates are written in. It needs no translations.
export const DEFAULT_LOCALE = 'en-CA';

export type AngularLocaleLoaders = Record<string, () => Promise<{ default: unknown }>>;

// Returns the installed locales, dropping malformed entries.
export function readRuntimeLocales(source: unknown): RuntimeLocale[] {
  if (!Array.isArray(source)) return [];
  return source.filter((entry): entry is RuntimeLocale =>
    !!entry && typeof entry === 'object'
    && typeof entry.code === 'string'
    && Array.isArray(entry.langPrefixes) && entry.langPrefixes.every((p: unknown) => typeof p === 'string')
    && (entry.angularLocale === undefined || typeof entry.angularLocale === 'string'));
}

// The stored choice wins, even when the forum no longer offers it (then: English). Without one, the
// first installed locale matching the browser's languages.
export function chooseLocale(
  locales: RuntimeLocale[], stored: string | null, languages: readonly string[],
): RuntimeLocale | undefined {
  if (stored) return locales.find(l => l.code === stored);
  for (const lang of languages) {
    const match = locales.find(l => l.langPrefixes.some(p => lang.startsWith(p)));
    if (match) return match;
  }
  return undefined;
}

// Loads the locale's strings and Angular locale data, and returns the LOCALE_ID to start with. Any
// failure leaves the app in English rather than stopping it from starting.
export async function activateLocale(
  locale: RuntimeLocale | undefined, angularLocales: AngularLocaleLoaders, fetchFn: typeof fetch = fetch,
): Promise<string> {
  if (!locale) return DEFAULT_LOCALE;
  const loader = locale.angularLocale ? angularLocales[locale.angularLocale] : undefined;
  try {
    const [translations, angularLocale] = await Promise.all([fetchTranslations(locale.code, fetchFn), loader?.()]);
    if (angularLocale) registerLocaleData(angularLocale.default);
    loadTranslations(translations);
    return locale.code;
  } catch (err) {
    console.error(`Failed to load the ${locale.code} translations`, err);
    return DEFAULT_LOCALE;
  }
}

async function fetchTranslations(code: string, fetchFn: typeof fetch): Promise<Record<string, string>> {
  const response = await fetchFn(`${environment.apiUrl}/locale/translations/${encodeURIComponent(code)}`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: unknown = await response.json();
  if (!body || typeof body !== 'object') throw new Error('translations are not an object');
  return Object.fromEntries(
    Object.entries(body).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
}
