/// <reference types="@angular/localize" />

import { ApplicationRef, LOCALE_ID } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';
import { createCustomElement } from '@angular/elements';
import { PostInsertComponent } from './app/components/post-insert/post-insert.component';
import { SpoilerBoxComponent } from './app/components/spoiler-box/spoiler-box.component';
import { QuoteBoxComponent } from './app/components/quote-box/quote-box.component';
import { TooltipBoxComponent } from './app/components/tooltip-box/tooltip-box.component';
import { AngularLocaleLoaders, activateLocale, chooseLocale, readRuntimeLocales } from './app/runtime-locales/runtime-locales';
import { RUNTIME_TEMPLATES, prepareRuntimeTemplates, readRuntimeTemplates } from './app/runtime-templates/runtime-templates';
import { HEADER_OVERRIDABLE } from './app/components/header/header.component';
import { NAVLINKS_OVERRIDABLE } from './app/components/navlinks/navlinks.component';
import { ULINKS_OVERRIDABLE } from './app/components/ulinks/ulinks.component';

// Explicit static imports so esbuild bundles only what's listed here.
// The backend names one of these keys as a locale's angularLocale.
const ANGULAR_LOCALES: AngularLocaleLoaders = {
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

const storedLocale = localStorage.getItem('locale');
const browserLanguages: readonly string[] = navigator.languages?.length ? navigator.languages : [navigator.language];
const locale = chooseLocale(readRuntimeLocales(window.__cuentoLocales), storedLocale, browserLanguages);
if (!storedLocale && locale) {
  localStorage.setItem('locale', locale.code);
}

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

async function bootstrap(): Promise<void> {
  // Custom templates resolve i18n via $localize at first render, so compiling can overlap locale loading.
  // The header is on every page, so it compiles before the first render; the rest compile on first use.
  const [localeId, runtimeTemplates] = await Promise.all([
    activateLocale(locale, ANGULAR_LOCALES),
    prepareRuntimeTemplates(readRuntimeTemplates(window.__cuentoRuntimeTemplates), [HEADER_OVERRIDABLE, NAVLINKS_OVERRIDABLE, ULINKS_OVERRIDABLE]),
  ]);
  const config = {
    ...appConfig,
    providers: [
      ...appConfig.providers,
      { provide: RUNTIME_TEMPLATES, useValue: runtimeTemplates },
      { provide: LOCALE_ID, useValue: localeId },
    ],
  };
  await bootstrapApplication(AppComponent, config).then(registerCustomElements);
}

bootstrap().catch(err => console.error(err));
