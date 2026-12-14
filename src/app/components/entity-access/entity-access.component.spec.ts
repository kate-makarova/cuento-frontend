import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { EntityAccessComponent } from './entity-access.component';
import { ApiService } from '../../services/api.service';
import { EntityAccess } from '../../models/Permission';

describe('EntityAccessComponent', () => {
  let fixture: ComponentFixture<EntityAccessComponent>;
  let access: EntityAccess;
  let posts: { endpoint: string; body: unknown }[];
  let gets: string[];
  let postResult: () => Observable<unknown>;

  beforeEach(() => {
    access = {
      grants: [{ id: 11, subject_type: 'character', subject_id: 4, subject_name: 'Arya', action: 'edit' }],
      actions: [{ action: 'edit', label: 'Edit' }, { action: 'manage_access', label: 'Manage access' }],
      roles: [{ id: 1, name: 'guest' }, { id: 2, name: 'user' }],
    };
    posts = [];
    gets = [];
    postResult = () => of(access);
    const api = {
      get: (endpoint: string) => {
        gets.push(endpoint);
        if (endpoint === 'entity-access/chronology/5') return of(access);
        if (endpoint.startsWith('user/autocomplete/')) return of([{ id: 7, username: 'Bran', avatar: null }]);
        if (endpoint === 'factions/get') return of([{ id: 3, name: 'House' }]);
        return of([]);
      },
      post: (endpoint: string, body: unknown) => {
        posts.push({ endpoint, body });
        return postResult();
      },
    };
    TestBed.configureTestingModule({
      imports: [EntityAccessComponent],
      providers: [{ provide: ApiService, useValue: api }],
    });
    createAndOpen();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const openButton = () => el().querySelector('.entity-access-open') as HTMLButtonElement;
  function create() {
    fixture = TestBed.createComponent(EntityAccessComponent);
    fixture.componentRef.setInput('entityType', 'chronology');
    fixture.componentRef.setInput('entityId', 5);
    fixture.detectChanges();
  }
  function createAndOpen() {
    create();
    openButton().click();
    fixture.detectChanges();
  }
  const selects = () => el().querySelectorAll('.entity-access-add select') as NodeListOf<HTMLSelectElement>;
  const choose = (select: HTMLSelectElement, value: string) => {
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const addButton = () => el().querySelector('.entity-access-submit') as HTMLButtonElement;

  it('shows only the lock button and loads nothing until it is clicked', () => {
    gets = [];
    create();
    expect(openButton().textContent).toContain('🔒');
    expect(openButton().textContent).toContain('Access');
    expect(el().querySelector('.modal-overlay')).toBeNull();
    expect(gets).toEqual([]);

    openButton().click();
    fixture.detectChanges();
    expect(gets).toEqual(['entity-access/chronology/5']);
    expect(el().querySelector('.modal-overlay .entity-access')).not.toBeNull();
  });

  const closers: [string, () => void][] = [
    ['the × button', () => (el().querySelector('.entity-access-close') as HTMLButtonElement).click()],
    ['a click on the backdrop', () => (el().querySelector('.modal-overlay') as HTMLElement).click()],
    ['Escape', () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))],
  ];
  for (const [name, close] of closers) {
    it(`closes with ${name}`, () => {
      close();
      fixture.detectChanges();
      expect(el().querySelector('.modal-overlay')).toBeNull();
      expect(openButton()).not.toBeNull();
    });
  }

  it('stays open when clicking inside the dialog', () => {
    (el().querySelector('.entity-access h2') as HTMLElement).click();
    fixture.detectChanges();
    expect(el().querySelector('.modal-overlay')).not.toBeNull();
  });

  it('drops a half-filled choice on close and reloads on reopening', () => {
    choose(selects()[0], 'role');
    choose(selects()[1], '2');
    (el().querySelector('.entity-access-close') as HTMLButtonElement).click();
    fixture.detectChanges();
    gets = [];
    openButton().click();
    fixture.detectChanges();
    expect(gets).toEqual(['entity-access/chronology/5']);
    expect(fixture.componentInstance.subject()).toBeNull();
  });

  it('closes when it is pointed at another item', () => {
    fixture.componentRef.setInput('entityId', 6);
    fixture.detectChanges();
    expect(el().querySelector('.modal-overlay')).toBeNull();
  });

  it('lists the grants with labels', () => {
    const grant = el().querySelector('.entity-access-grant')!;
    expect(grant.querySelector('.entity-access-subject')!.textContent).toContain('Character: Arya');
    expect(grant.querySelector('.entity-access-action')!.textContent).toContain('Edit');
  });

  it('says so when nobody has access', () => {
    access.grants = [];
    createAndOpen();
    expect(el().querySelector('.entity-access-empty')).not.toBeNull();
  });

  it('finds a user by name and grants the chosen right', fakeAsync(() => {
    expect(addButton().disabled).toBeTrue();
    const input = el().querySelector('.entity-access-search input') as HTMLInputElement;
    input.value = 'Br';
    input.dispatchEvent(new Event('input'));
    tick(250);
    fixture.detectChanges();
    (el().querySelector('.entity-access-results button') as HTMLButtonElement).click();
    fixture.detectChanges();
    choose(selects()[1], 'manage_access');
    expect(addButton().disabled).toBeFalse();
    addButton().click();

    expect(posts).toEqual([{ endpoint: 'entity-access/chronology/5/grant', body: { subject_type: 'user', subject_id: 7, action: 'manage_access' } }]);
  }));

  it('grants to a role picked from the list', () => {
    choose(selects()[0], 'role');
    choose(selects()[1], '2');
    addButton().click();
    expect(posts[0].body).toEqual({ subject_type: 'role', subject_id: 2, action: 'edit' });
  });

  it('offers factions from the faction list', () => {
    choose(selects()[0], 'faction');
    const options = [...selects()[1].options].map(o => o.textContent!.trim());
    expect(options).toContain('House');
  });

  it('removes a grant', () => {
    (el().querySelector('.entity-access-remove') as HTMLButtonElement).click();
    expect(posts).toEqual([{ endpoint: 'entity-access/delete/11', body: {} }]);
  });

  it('shows the server error when a change fails', () => {
    postResult = () => throwError(() => ({ error: { error: 'Not allowed' } }));
    (el().querySelector('.entity-access-remove') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el().querySelector('.entity-access-error')!.textContent).toContain('Not allowed');
  });
});
