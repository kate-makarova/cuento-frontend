import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { OverridableComponent, findTemplateError } from '../runtime-templates/runtime-templates';
import { HEADER_OVERRIDABLE } from '../components/header/header.component';
import { NAVLINKS_OVERRIDABLE } from '../components/navlinks/navlinks.component';
import { ULINKS_OVERRIDABLE } from '../components/ulinks/ulinks.component';
import { CATEGORY_OVERRIDABLE } from '../components/category/category.component';
import { FOOTER_STATISTICS_OVERRIDABLE } from '../components/footer-statistics/footer-statistics.component';
import { EPISODE_HEADER_OVERRIDABLE } from '../components/episode-header/episode-header.component';
import { CHARACTER_SHEET_HEADER_OVERRIDABLE } from '../components/character-sheet-header/character-sheet-header.component';
import { WANTED_CHARACTER_HEADER_OVERRIDABLE } from '../components/wanted-character-header/wanted-character-header.component';
import { WANTED_CHARACTER_CARD_OVERRIDABLE } from '../components/wanted-character-card/wanted-character-card.component';

const OVERRIDABLE_BY_KEY: Record<string, OverridableComponent> = Object.fromEntries(
  [
    HEADER_OVERRIDABLE, NAVLINKS_OVERRIDABLE, ULINKS_OVERRIDABLE, CATEGORY_OVERRIDABLE, FOOTER_STATISTICS_OVERRIDABLE, EPISODE_HEADER_OVERRIDABLE,
    CHARACTER_SHEET_HEADER_OVERRIDABLE, WANTED_CHARACTER_HEADER_OVERRIDABLE, WANTED_CHARACTER_CARD_OVERRIDABLE,
  ].map(component => [component.key, component]),
);

// Admin-side helpers for editing custom component templates.
// componentName is the backend's component name, e.g. "src/app/components/header"; its last segment is the key.
@Injectable({ providedIn: 'root' })
export class ComponentTemplateService {
  private http = inject(HttpClient);

  // The default template, shipped with the build under /template-defaults (see angular.json assets).
  loadDefault(componentName: string): Observable<string> {
    const key = componentKey(componentName);
    return this.http.get(`/template-defaults/${key}/${key}.component.html`, { responseType: 'text' });
  }

  // Compiles source the way visitors' browsers will; returns the compile error, or null when it compiles.
  async findError(componentName: string, source: string): Promise<string | null> {
    const component = OVERRIDABLE_BY_KEY[componentKey(componentName)];
    if (!component) return $localize`:@@admin.componentTemplate.unknownComponent:Unknown component: ${componentName}:INTERPOLATION:`;
    return findTemplateError(component, source);
  }
}

function componentKey(componentName: string): string {
  return componentName.split('/').pop() ?? '';
}
