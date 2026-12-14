import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { FactionEditModalComponent } from './faction-edit-modal.component';
import { ApiService } from '../../services/api.service';
import { FactionPage } from '../../models/Chronology';

describe('FactionEditModalComponent', () => {
  let fixture: ComponentFixture<FactionEditModalComponent>;
  let posts: { endpoint: string; body: unknown }[];
  let closed: number;
  let saved: number;
  const faction: FactionPage = {
    id: 8, name: 'House', level: 0, icon: null, description_html: '<b>Proud</b>', description: '[b]Proud[/b]',
    parent_id: null, parent_name: null, faction_status: 0,
  };

  beforeEach(async () => {
    posts = [];
    closed = 0;
    saved = 0;
    TestBed.configureTestingModule({
      imports: [FactionEditModalComponent],
      providers: [{ provide: ApiService, useValue: { get: () => of({}), post: (endpoint: string, body: unknown) => { posts.push({ endpoint, body }); return of({}); } } }],
    });
    fixture = TestBed.createComponent(FactionEditModalComponent);
    fixture.componentRef.setInput('faction', faction);
    fixture.componentInstance.closed.subscribe(() => closed++);
    fixture.componentInstance.saved.subscribe(() => saved++);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const type = (selector: string, value: string) => {
    const input = el().querySelector(selector) as HTMLInputElement | HTMLTextAreaElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const cancel = () => (el().querySelector('.faction-edit-cancel') as HTMLButtonElement).click();

  it('fills the form from the faction', () => {
    expect((el().querySelector('#faction-edit-name') as HTMLInputElement).value).toBe('House');
    expect((el().querySelector('#faction-edit-description') as HTMLTextAreaElement).value).toBe('[b]Proud[/b]');
  });

  it('closes at once when nothing changed', async () => {
    cancel();
    await fixture.whenStable();
    expect(closed).toBe(1);
    expect(el().ownerDocument.querySelector('app-unsaved-changes-modal')).toBeNull();
  });

  it('asks before discarding changes', async () => {
    type('#faction-edit-name', 'Great House');
    cancel();
    fixture.detectChanges();
    expect(el().querySelector('app-unsaved-changes-modal')).not.toBeNull();
    fixture.componentInstance.leave.discard();
    await fixture.whenStable();
    expect(closed).toBe(1);
  });

  it('keeps editing when the user says so', async () => {
    type('#faction-edit-name', 'Great House');
    cancel();
    fixture.componentInstance.leave.keepEditing();
    await fixture.whenStable();
    expect(closed).toBe(0);
  });

  it('saves only the name, description and icon', () => {
    type('#faction-edit-name', ' Great House ');
    type('#faction-edit-icon', '🏰');
    (el().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    expect(posts).toEqual([{ endpoint: 'faction/update/8', body: { name: 'Great House', description: '[b]Proud[/b]', icon: '🏰' } }]);
    expect(saved).toBe(1);
  });
});
