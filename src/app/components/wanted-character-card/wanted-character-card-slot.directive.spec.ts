import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { WantedCharacterCardSlotDirective } from './wanted-character-card-slot.directive';
import { WantedCharacter } from '../../models/WantedCharacter';
import { RUNTIME_TEMPLATES, RuntimeTemplateRegistry } from '../../runtime-templates/runtime-templates';

const WANTED: WantedCharacter = {
  id: 1, name: 'Zevran', is_claimed: false, author_user_id: 2, date_created: '', character_claim_id: null,
  is_deleted: null, topic_id: 4, custom_fields: { custom_fields: {}, field_config: [] }, factions: null,
  claim_record: null, active_claim_record: null,
};

// The list page's usage: expand/collapse state lives in the page and flows back as an input.
@Component({
  standalone: true,
  imports: [WantedCharacterCardSlotDirective],
  template: `
    <div class="list">
      <ng-container appWantedCharacterCard
        [wantedCharacter]="wanted"
        [expanded]="expanded()"
        [isAuthenticated]="true"
        (expand)="expanded.set(true)"
        (collapse)="expanded.set(false)"
        (claim)="claims = claims + 1" />
    </div>`,
})
class ListPageComponent {
  wanted = WANTED;
  expanded = signal(false);
  claims = 0;
}

function render(templates: Record<string, string>) {
  TestBed.configureTestingModule({
    imports: [ListPageComponent],
    providers: [provideRouter([]), { provide: RUNTIME_TEMPLATES, useValue: new RuntimeTemplateRegistry(templates) }],
  });
  const fixture = TestBed.createComponent(ListPageComponent);
  fixture.detectChanges();
  return fixture;
}

describe('WantedCharacterCardSlotDirective', () => {
  beforeAll(async () => {
    await import('@angular/compiler');
  });

  it('renders the default card in place, with expand/collapse working through the page', () => {
    const fixture = render({});
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('.list > app-wanted-character-card .card-name a')?.textContent?.trim()).toBe('Zevran');
    (el.querySelector('.card-show-more') as HTMLElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.wanted-card--expanded')).not.toBeNull();

    (el.querySelector('.card-hide span') as HTMLElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.wanted-card--expanded')).toBeNull();
  });

  it('renders the forum\'s custom card with the same inputs and outputs', () => {
    const fixture = render({
      'wanted-character-card': `
        <div class="custom-card" [class.open]="expanded">{{ wantedCharacter.name }}</div>
        <button class="open" (click)="expand.emit()">open</button>
        <button class="claim" (click)="claim.emit()">claim</button>`,
    });
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('.custom-card')?.textContent?.trim()).toBe('Zevran');
    expect(el.querySelector('.wanted-card')).toBeNull();

    (el.querySelector('button.open') as HTMLElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.custom-card.open')).not.toBeNull();

    (el.querySelector('button.claim') as HTMLElement).click();
    expect(fixture.componentInstance.claims).toBe(1);
  });
});
