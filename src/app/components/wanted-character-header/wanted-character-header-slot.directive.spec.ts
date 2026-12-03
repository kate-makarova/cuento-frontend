import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { WantedCharacterHeaderSlotDirective } from './wanted-character-header-slot.directive';
import { WantedCharacter } from '../../models/WantedCharacter';
import { RUNTIME_TEMPLATES, RuntimeTemplateRegistry } from '../../runtime-templates/runtime-templates';

const WANTED: WantedCharacter = {
  id: 1, name: 'Zevran', is_claimed: false, author_user_id: 2, date_created: '', character_claim_id: null,
  is_deleted: null, topic_id: 4, custom_fields: { custom_fields: {}, field_config: [] }, factions: null,
  claim_record: null, active_claim_record: null,
};

@Component({
  standalone: true,
  imports: [WantedCharacterHeaderSlotDirective],
  template: `
    <ng-container appWantedCharacterHeader
      [wantedCharacter]="wanted"
      [isAuthenticated]="true"
      [canRevoke]="true"
      (claim)="events.push('claim')"
      (revoke)="events.push('revoke')" />`,
})
class TopicPageComponent {
  wanted = WANTED;
  events: string[] = [];
}

function render(templates: Record<string, string>) {
  TestBed.configureTestingModule({
    imports: [TopicPageComponent],
    providers: [provideRouter([]), { provide: RUNTIME_TEMPLATES, useValue: new RuntimeTemplateRegistry(templates) }],
  });
  const fixture = TestBed.createComponent(TopicPageComponent);
  fixture.detectChanges();
  return fixture;
}

describe('WantedCharacterHeaderSlotDirective', () => {
  beforeAll(async () => {
    await import('@angular/compiler');
  });

  it('renders the default header in place', () => {
    const el: HTMLElement = render({}).nativeElement;
    expect(el.querySelector('app-wanted-character-header')).not.toBeNull();
    expect(el.textContent).toContain('Zevran');
  });

  it('passes claim and revoke from a custom header to the page', () => {
    const fixture = render({
      'wanted-character-header': `
        <h1 class="custom-header">{{ wantedCharacter?.name }}</h1>
        @if (canRevoke) { <button class="revoke" (click)="revoke.emit()">revoke</button> }
        @if (isAuthenticated) { <button class="claim" (click)="claim.emit()">claim</button> }`,
    });
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('.custom-header')?.textContent?.trim()).toBe('Zevran');
    (el.querySelector('button.claim') as HTMLElement).click();
    (el.querySelector('button.revoke') as HTMLElement).click();
    expect(fixture.componentInstance.events).toEqual(['claim', 'revoke']);
  });
});
