import { TestBed } from '@angular/core/testing';
import { HttpParams } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { FactionPageComponent } from './faction-page.component';
import { ApiService } from '../services/api.service';
import { ChronologyListPage, FactionPageResponse } from '../models/Chronology';

describe('FactionPageComponent', () => {
  let factionResponse: FactionPageResponse | null;
  let listPages: ChronologyListPage[];
  let listRequests: HttpParams[];
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    factionResponse = {
      faction: {
        id: 8, name: 'House', level: 1, icon: null, description_html: '<b>Proud</b>', description: '[b]Proud[/b]',
        parent_id: 7, parent_name: 'Realm', faction_status: 0,
      },
      can_create_chronology: false,
      access: { can_edit: false, can_delete: false, can_manage_access: false },
    };
    listPages = [];
    listRequests = [];
    const api = {
      get: (endpoint: string, params?: HttpParams) => {
        if (endpoint === 'faction/8') return factionResponse ? of(factionResponse) : throwError(() => ({ status: 404 }));
        if (endpoint === 'chronologies') {
          listRequests.push(params!);
          return of(listPages.shift() ?? { chronologies: [], has_more: false, can_create: false });
        }
        if (endpoint === 'faction/8/topics') return of({ topics: [], has_more: false });
        return of([]);
      },
      post: () => of({}),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'faction/:id', component: FactionPageComponent }]),
        { provide: ApiService, useValue: api },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  function el(): HTMLElement {
    return harness.routeNativeElement!;
  }

  it('shows the faction, its parent and its chronologies', async () => {
    listPages.push({ chronologies: [{ id: 5, title: 'Ages', faction_id: 8, faction_name: 'House' }], has_more: false, can_create: false });
    await harness.navigateByUrl('/faction/8');

    expect(el().querySelector('h1')!.textContent).toContain('House');
    expect(el().querySelector('.faction-page-parent a')!.getAttribute('href')).toBe('/faction/7');
    expect(el().querySelector('.faction-page-description')!.innerHTML).toContain('<b>Proud</b>');
    expect(listRequests[0].get('faction_id')).toBe('8');
    const link = el().querySelector('.chronology-list-items a') as HTMLAnchorElement;
    expect(link.textContent).toContain('Ages');
    expect(link.getAttribute('href')).toBe('/chronology/5');
    expect(el().querySelector('.chronology-list-faction')).toBeNull();
  });

  it('hides the create button from those not allowed', async () => {
    await harness.navigateByUrl('/faction/8');
    expect(el().querySelector('.chronology-create')).toBeNull();
    expect(el().querySelector('.chronology-list-empty')).not.toBeNull();
  });

  it('opens the create form preset to the faction for those allowed', async () => {
    listPages.push({ chronologies: [], has_more: false, can_create: true });
    await harness.navigateByUrl('/faction/8');

    (el().querySelector('.chronology-create') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(el().querySelector('app-chronology-form-modal')).not.toBeNull();
  });

  it('pages through the chronologies', async () => {
    listPages.push(
      { chronologies: [{ id: 1, title: 'A', faction_id: 8, faction_name: 'House' }], has_more: true, can_create: false },
      { chronologies: [{ id: 2, title: 'B', faction_id: 8, faction_name: 'House' }], has_more: false, can_create: false },
    );
    await harness.navigateByUrl('/faction/8');

    (el().querySelector('.chronology-load-more') as HTMLButtonElement).click();
    harness.detectChanges();

    expect(listRequests[1].get('page')).toBe('2');
    expect(Array.from(el().querySelectorAll('.chronology-list-items li')).map(li => li.textContent!.trim())).toEqual(['A', 'B']);
  });

  it('hides edit and access from those without rights', async () => {
    await harness.navigateByUrl('/faction/8');
    expect(el().querySelector('.faction-page-edit')).toBeNull();
    expect(el().querySelector('app-entity-access')).toBeNull();
  });

  it('lets an editor open the edit form', async () => {
    factionResponse!.access = { can_edit: true, can_delete: false, can_manage_access: false };
    await harness.navigateByUrl('/faction/8');
    (el().querySelector('.faction-page-edit') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(el().querySelector('app-faction-edit-modal')).not.toBeNull();
    expect(el().querySelector('app-entity-access')).toBeNull();
  });

  it('shows the topics block without the add box to those who cannot edit', async () => {
    await harness.navigateByUrl('/faction/8');
    expect(el().querySelector('app-faction-topics-block')).not.toBeNull();
    expect(el().querySelector('.faction-topics-add')).toBeNull();
  });

  it('lets an editor link topics', async () => {
    factionResponse!.access = { can_edit: true, can_delete: false, can_manage_access: false };
    await harness.navigateByUrl('/faction/8');
    expect(el().querySelector('.faction-topics-add')).not.toBeNull();
  });

  it('shows the access panel to those who manage access', async () => {
    factionResponse!.access = { can_edit: false, can_delete: false, can_manage_access: true };
    await harness.navigateByUrl('/faction/8');
    expect(el().querySelector('app-entity-access')).not.toBeNull();
  });

  it('says when the faction does not exist', async () => {
    factionResponse = null;
    await harness.navigateByUrl('/faction/8');
    expect(el().querySelector('.faction-not-found')).not.toBeNull();
    expect(el().querySelector('app-chronology-list-block')).toBeNull();
  });
});
