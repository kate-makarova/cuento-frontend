/// <reference types="@angular/localize" />

import { ApplicationRef } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';
import { loadTranslations } from '@angular/localize';
import { registerLocaleData } from '@angular/common';
import { createCustomElement } from '@angular/elements';
import { PostInsertComponent } from './app/components/post-insert/post-insert.component';
import { SpoilerBoxComponent } from './app/components/spoiler-box/spoiler-box.component';
import { QuoteBoxComponent } from './app/components/quote-box/quote-box.component';
import { TooltipBoxComponent } from './app/components/tooltip-box/tooltip-box.component';
import { LOCALES } from './locale_config';
import { RUNTIME_TEMPLATES, prepareRuntimeTemplates, readRuntimeTemplates } from './app/runtime-templates/runtime-templates';
import { HEADER_OVERRIDABLE } from './app/components/header/header.component';

// Explicit static imports so esbuild bundles only what's listed here.
// The backend writes angularLocale as a string key into this map.
const ANGULAR_LOCALES: Record<string, () => Promise<any>> = {
  'ru': () => import('@angular/common/locales/ru'),
  'zh': () => import('@angular/common/locales/zh'),
  'zh-Hans': () => import('@angular/common/locales/zh-Hans'),
  'zh-Hant': () => import('@angular/common/locales/zh-Hant'),
  'de': () => import('@angular/common/locales/de'),
  'fr': () => import('@angular/common/locales/fr'),
  'es': () => import('@angular/common/locales/es'),
  'pt': () => import('@angular/common/locales/pt'),
  'it': () => import('@angular/common/locales/it'),
  'ja': () => import('@angular/common/locales/ja'),
  'ko': () => import('@angular/common/locales/ko'),
  'pl': () => import('@angular/common/locales/pl'),
  'uk': () => import('@angular/common/locales/uk'),
  'tr': () => import('@angular/common/locales/tr'),
  'ar': () => import('@angular/common/locales/ar'),
};

function detectGuestLocale(): string | null {
  const languages: readonly string[] = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const lang of languages) {
    const match = LOCALES.find(def => def.langPrefixes.some(p => lang.startsWith(p)));
    if (match) return match.code;
  }
  return null;
}

const storedLocale = localStorage.getItem('locale');
const locale = storedLocale ?? detectGuestLocale();
if (!storedLocale && locale) {
  localStorage.setItem('locale', locale);
}
const locDef = LOCALES.find(d => d.code === locale);

function registerCustomElements(appRef: ApplicationRef): void {
  const PostInsertElement = createCustomElement(PostInsertComponent, { injector: appRef.injector });
  customElements.define('post-insert', PostInsertElement);

  const SpoilerBoxElement = createCustomElement(SpoilerBoxComponent, { injector: appRef.injector });
  customElements.define('spoiler-box', SpoilerBoxElement);

  const QuoteBoxElement = createCustomElement(QuoteBoxComponent, { injector: appRef.injector });
  customElements.define('quote-box', QuoteBoxElement);

  const TooltipBoxElement = createCustomElement(TooltipBoxComponent, { injector: appRef.injector });
  customElements.define('tooltip-box', TooltipBoxElement);
}

async function loadLocale(): Promise<void> {
  if (!locDef) return;
  const angularLocaleKey = locDef.angularLocale;
  const loader = angularLocaleKey ? ANGULAR_LOCALES[angularLocaleKey] : undefined;
  const [translations, angularLocaleModule] = await Promise.all([
    locDef.translations(),
    loader?.(),
  ]);
  if (angularLocaleModule) registerLocaleData(angularLocaleModule.default);
  loadTranslations(translations);
}

async function bootstrap(): Promise<void> {
  // Custom templates resolve i18n via $localize at first render, so compiling can overlap locale loading.
  // The header is on every page, so it compiles before the first render; the rest compile on first use.
  const [, runtimeTemplates] = await Promise.all([
    loadLocale(),
    prepareRuntimeTemplates(readRuntimeTemplates(window.__cuentoRuntimeTemplates), [HEADER_OVERRIDABLE]),
  ]);
  const config = {
    ...appConfig,
    providers: [...appConfig.providers, { provide: RUNTIME_TEMPLATES, useValue: runtimeTemplates }],
  };
  await bootstrapApplication(AppComponent, config).then(registerCustomElements);
}

bootstrap().catch(err => console.error(err));
