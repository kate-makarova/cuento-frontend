import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PermissionMatrixComponent } from './permission-matrix.component';
import { ApiService } from '../../services/api.service';
import { PermissionMatrixSave } from '../../models/Permission';
import { matrixResponse } from './permission-matrix-state.spec';

describe('PermissionMatrixComponent', () => {
  let fixture: ComponentFixture<PermissionMatrixComponent>;
  let component: PermissionMatrixComponent;
  let saved: PermissionMatrixSave[];

  beforeEach(() => {
    saved = [];
    const api = {
      get: () => of(matrixResponse()),
      post: (_: string, body: PermissionMatrixSave) => {
        saved.push(body);
        return of({});
      },
    };
    TestBed.configureTestingModule({
      imports: [PermissionMatrixComponent],
      providers: [{ provide: ApiService, useValue: api }],
    });
    fixture = TestBed.createComponent(PermissionMatrixComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const section = (id: string) => el().querySelector('#' + id) as HTMLElement;
  const rowLabels = (id: string) => [...section(id).querySelectorAll('tbody tr td:first-child')].map(td => td.textContent!.trim());
  const boxes = (id: string) => [...section(id).querySelectorAll('tbody input[type=checkbox]')] as HTMLInputElement[];

  it('shows each section, with the endpoint matrix collapsed under Advanced', () => {
    expect(rowLabels('permissions-subforums')).toEqual(['View subforum', 'Post', 'Create topics']);
    expect(rowLabels('permissions-interface')).toEqual(['Show admin page']);
    expect(rowLabels('permissions-general')).toEqual(["Edit others' user data"]);
    const advanced = section('permissions-advanced') as HTMLDetailsElement;
    expect(advanced.tagName).toBe('DETAILS');
    expect(advanced.open).toBeFalse();
    expect(rowLabels('permissions-advanced')).toEqual(['Create a faction', 'Create topic', 'Create a chronology']);
  });

  it('shows the permissions of the chosen subforum', () => {
    expect(boxes('permissions-subforums').map(b => b.checked)).toEqual([true, true, true, false, true, true, false, false, true]);
    const select = section('permissions-subforums').querySelector('select') as HTMLSelectElement;
    select.value = '9';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(boxes('permissions-subforums').map(b => b.checked)).toEqual([false, false, true, false, false, true, false, false, true]);
  });

  it('shows one entity type at a time, with All and Own columns', () => {
    const headings = [...section('permissions-entities').querySelectorAll('thead tr:nth-child(2) th')].map(th => th.textContent!.trim());
    expect(headings).toEqual(['All', 'Own', 'All', 'Own', 'All', 'Own']);
    expect(rowLabels('permissions-entities')).toEqual(['Create', 'Edit']);
    const tabs = section('permissions-entities').querySelectorAll('.matrix-tab') as NodeListOf<HTMLButtonElement>;
    tabs[1].click();
    fixture.detectChanges();
    expect(rowLabels('permissions-entities')).toEqual(['Edit']);
    // factions have no owner: three role cells with a box, three empty
    expect(boxes('permissions-entities').length).toBe(3);
  });

  it('counts a ticked box as unsaved until saved, then saves both kinds of permission', () => {
    expect(component.hasUnsavedChanges()).toBeFalse();
    boxes('permissions-entities')[0].click(); // guest: create all chronologies
    fixture.detectChanges();
    expect(component.hasUnsavedChanges()).toBeTrue();

    (el().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    expect(saved.length).toBe(1);
    expect(saved[0].entity_permissions).toContain({ role_id: 1, entity_type: 'chronology', action: 'create', scope: 'all' });
    expect(saved[0].permissions).toContain('1.guest.subforum_read:4');
    expect(saved[0].permissions).toContain('0.user./faction/create');
    expect(component.hasUnsavedChanges()).toBeFalse();
  });

  it('lets the user leave at once when nothing changed', async () => {
    expect(await component.confirmLeave()).toBeTrue();
  });

  it('asks before leaving with unsaved changes', async () => {
    boxes('permissions-general')[0].click();
    fixture.detectChanges();
    const leaving = component.confirmLeave();
    fixture.detectChanges();
    expect(el().querySelector('app-unsaved-changes-modal')).not.toBeNull();
    component.leave.keepEditing();
    expect(await leaving).toBeFalse();
  });

  describe('endpoints a permission needs', () => {
    const advanced = () => section('permissions-advanced') as HTMLDetailsElement;
    const changes = () => advanced().querySelector('summary .matrix-advanced-changes')?.textContent?.trim() ?? null;
    const notice = (id: string) => section(id).querySelector('.matrix-notice')?.textContent?.trim() ?? null;
    const setAdvancedOpen = (open: boolean) => {
      advanced().open = open;
      advanced().dispatchEvent(new Event('toggle'));
      fixture.detectChanges();
    };
    // Endpoint boxes: rows faction, topic, chronology; columns guest, user, admin.
    const endpointBox = (row: number, role: number) => boxes('permissions-advanced')[row * 3 + role];

    it('ticks the endpoint a subforum permission needs and says so', () => {
      boxes('permissions-subforums')[7].click(); // user: create topics in Game
      fixture.detectChanges();
      expect(endpointBox(1, 1).checked).toBeTrue();
      expect(endpointBox(1, 0).checked).toBeFalse();
      expect(notice('permissions-subforums')).toContain('Also allowed for user');
      expect(notice('permissions-subforums')).toContain('Create topics (Game)');
      expect(notice('permissions-subforums')).toContain('Create topic (/topic/create)');
      expect(endpointBox(1, 1).parentElement!.querySelector('.permission-auto-mark')).not.toBeNull();
    });

    it('shows the number of endpoint changes only while Advanced is collapsed', () => {
      expect(changes()).toBeNull();
      boxes('permissions-subforums')[7].click();
      fixture.detectChanges();
      expect(changes()).toBe('(1 change)');
      boxes('permissions-subforums')[6].click(); // guest too: a second endpoint change
      fixture.detectChanges();
      expect(changes()).toBe('(2 changes)');
      setAdvancedOpen(true);
      expect(changes()).toBeNull();
      setAdvancedOpen(false);
      expect(changes()).toBe('(2 changes)');

      (el().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
      fixture.detectChanges();
      expect(changes()).toBeNull();
      expect(endpointBox(1, 1).parentElement!.querySelector('.permission-auto-mark')).toBeNull();
    });

    it('ticks the endpoint an entity action needs', () => {
      boxes('permissions-entities')[0].click(); // guest: create all chronologies
      fixture.detectChanges();
      expect(endpointBox(2, 0).checked).toBeTrue();
      expect(notice('permissions-entities')).toContain('Chronologies: Create, All');
    });

    it('says nothing when the role already has the endpoint', () => {
      boxes('permissions-entities')[4].click(); // admin: create all chronologies; admin has the endpoint
      fixture.detectChanges();
      expect(notice('permissions-entities')).toBeNull();
      expect(component.endpointChanges()).toBe(0);
    });

    it('warns when an unticked endpoint is still needed, and keeps it unticked', () => {
      setAdvancedOpen(true);
      endpointBox(2, 1).click(); // user: create a chronology, needed by the user's chronology create grant
      fixture.detectChanges();
      expect(endpointBox(2, 1).checked).toBeFalse();
      const warning = advanced().querySelector('.matrix-notice--warning')?.textContent ?? '';
      expect(warning).toContain('user still needs this endpoint for: Chronologies: Create, All');
    });

    it('does not warn when an unticked endpoint is not needed', () => {
      setAdvancedOpen(true);
      endpointBox(0, 2).click(); // admin: create a faction
      fixture.detectChanges();
      expect(advanced().querySelector('.matrix-notice--warning')).toBeNull();
    });
  });

  describe('warning signs', () => {
    const warnings = (id: string) => [...section(id).querySelectorAll('.permission-warning')] as HTMLElement[];
    const endpointBox = (row: number, role: number) => boxes('permissions-advanced')[row * 3 + role];

    it('shows none while every ticked permission has its endpoints', () => {
      expect(warnings('permissions-subforums').length).toBe(0);
      expect(warnings('permissions-entities').length).toBe(0);
    });

    it('marks a ticked permission whose endpoint was unticked, with the endpoint in the tooltip', () => {
      endpointBox(2, 1).click(); // user loses "Create a chronology"
      fixture.detectChanges();
      const signs = warnings('permissions-entities');
      expect(signs.length).toBe(1);
      expect(signs[0].querySelector('.permission-warning-popover li')!.textContent).toBe('Create a chronology (/chronology/create)');
      expect(signs[0].closest('td')!.querySelector('input')!.checked).toBeTrue();

      endpointBox(2, 1).click(); // ticked again
      fixture.detectChanges();
      expect(warnings('permissions-entities').length).toBe(0);
    });

    it('marks a ticked subforum permission whose endpoint is missing', () => {
      endpointBox(1, 2).click(); // admin loses "Create topic"; admin may create topics in Game
      fixture.detectChanges();
      const signs = warnings('permissions-subforums');
      expect(signs.length).toBe(1);
      expect(signs[0].querySelector('.permission-warning-popover li')!.textContent).toBe('Create topic (/topic/create)');
    });

    it('ticks the missing endpoints when Fix is pressed', () => {
      endpointBox(1, 2).click(); // admin loses "Create topic"
      fixture.detectChanges();
      (warnings('permissions-subforums')[0].querySelector('.permission-fix') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(endpointBox(1, 2).checked).toBeTrue();
      expect(warnings('permissions-subforums').length).toBe(0);
      expect(section('permissions-subforums').querySelector('.matrix-notice')!.textContent).toContain('Create topic (/topic/create)');
      expect(component.endpointChanges()).toBe(0); // back to what was loaded
    });

    it('fixes an entity grant for its own role only', () => {
      endpointBox(2, 1).click(); // user loses "Create a chronology"
      fixture.detectChanges();
      (warnings('permissions-entities')[0].querySelector('.permission-fix') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(endpointBox(2, 1).checked).toBeTrue();
      expect(endpointBox(2, 0).checked).toBeFalse();
      expect(endpointBox(2, 1).parentElement!.querySelector('.permission-auto-mark')).not.toBeNull();
      expect(warnings('permissions-entities').length).toBe(0);
    });
  });
});
