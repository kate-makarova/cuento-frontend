import { getLocaleId } from '@angular/common';
import { clearTranslations } from '@angular/localize';
import { DEFAULT_LOCALE, RuntimeLocale, activateLocale, chooseLocale, readRuntimeLocales } from './runtime-locales';

const RU: RuntimeLocale = { code: 'ru-RU', langPrefixes: ['ru'], angularLocale: 'ru' };
const DE: RuntimeLocale = { code: 'de-DE', langPrefixes: ['de'] };

function respond(body: unknown, status = 200): typeof fetch {
  return (() => Promise.resolve(new Response(JSON.stringify(body), { status }))) as typeof fetch;
}

// A message the way templates mark it, resolved against whatever translations are loaded.
function greeting(): string {
  return $localize`:@@test.greeting:Hello`;
}

describe('readRuntimeLocales', () => {
  it('keeps well-formed entries and drops the rest', () => {
    expect(readRuntimeLocales([
      RU,
      DE,
      { code: 'xx' },
      { code: 1, langPrefixes: ['x'] },
      { code: 'yy', langPrefixes: [1] },
      { code: 'zz', langPrefixes: ['z'], angularLocale: 5 },
      null,
    ])).toEqual([RU, DE]);
  });

  it('returns nothing when the script did not run or set something else', () => {
    expect(readRuntimeLocales(undefined)).toEqual([]);
    expect(readRuntimeLocales({ code: 'ru-RU' })).toEqual([]);
  });
});

describe('chooseLocale', () => {
  it('uses the stored locale when the forum offers it', () => {
    expect(chooseLocale([DE, RU], 'ru-RU', ['de-DE'])).toBe(RU);
  });

  it('falls back to English when the stored locale is no longer installed', () => {
    expect(chooseLocale([DE], 'ru-RU', ['de-DE'])).toBeUndefined();
  });

  it('picks the first browser language the forum offers for a visitor without a choice', () => {
    expect(chooseLocale([DE, RU], null, ['fr-FR', 'ru', 'de-DE'])).toBe(RU);
  });

  it('stays English when no browser language is offered', () => {
    expect(chooseLocale([RU], null, ['en-US'])).toBeUndefined();
  });
});

describe('activateLocale', () => {
  const angularLocales = { ru: () => import('@angular/common/locales/ru') };

  afterEach(() => clearTranslations());

  it('loads the strings and Angular locale data of the chosen locale', async () => {
    const id = await activateLocale(RU, angularLocales, respond({ 'test.greeting': 'Привет', bad: 1 }));

    expect(id).toBe('ru-RU');
    expect(greeting()).toBe('Привет');
    expect(getLocaleId('ru-RU')).toBe('ru');
  });

  it('requests the locale from the backend by code', async () => {
    const urls: string[] = [];
    const fetchFn = ((url: string) => {
      urls.push(url);
      return Promise.resolve(new Response('{}'));
    }) as typeof fetch;

    await activateLocale(DE, angularLocales, fetchFn);

    expect(urls.length).toBe(1);
    expect(urls[0]).toMatch(/\/locale\/translations\/de-DE$/);
  });

  it('starts in English without a locale and fetches nothing', async () => {
    const fetchFn = jasmine.createSpy('fetch');

    expect(await activateLocale(undefined, angularLocales, fetchFn)).toBe(DEFAULT_LOCALE);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(greeting()).toBe('Hello');
  });

  for (const [name, fetchFn] of [
    ['the backend answers 404', respond({ error: 'locale not found' }, 404)],
    ['the response is not an object', respond('nope')],
    ['the request fails', (() => Promise.reject(new TypeError('offline'))) as typeof fetch],
  ] as const) {
    it(`starts in English when ${name}`, async () => {
      spyOn(console, 'error');

      expect(await activateLocale(RU, angularLocales, fetchFn)).toBe(DEFAULT_LOCALE);
      expect(greeting()).toBe('Hello');
    });
  }
});
