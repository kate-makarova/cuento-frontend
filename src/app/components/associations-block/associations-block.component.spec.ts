import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AssociationsBlockComponent } from './associations-block.component';
import { ApiService } from '../../services/api.service';
import { PlaylistAssociation, TargetAssociations } from '../../models/Playlist';

function association(id: number, playlistId: number, name: string, overrides: Partial<PlaylistAssociation> = {}): PlaylistAssociation {
  return {
    id, playlist_id: playlistId, playlist_name: name, playlist_owner: 'member', entity_type: 'character', entity_id: 9,
    entity_name: 'Hero', topic_id: null, status: 'approved', proposed_by: 'member', can_remove: false, ...overrides,
  };
}

describe('AssociationsBlockComponent', () => {
  let fixture: ComponentFixture<AssociationsBlockComponent>;
  let current: TargetAssociations;
  let posts: { endpoint: string; body: any }[];
  let attachStatus: string;

  async function render(first: TargetAssociations, entityType = 'character') {
    current = first;
    posts = [];
    attachStatus = 'approved';
    const api = {
      get: (endpoint: string) => {
        if (endpoint === `associations/${entityType}/9`) return of(current);
        if (endpoint === 'playlists/mine') {
          return of({ playlists: [
            { id: 1, name: 'Already here', entry_count: 1, associations: [] },
            { id: 2, name: 'Fresh mix', entry_count: 2, associations: [] },
          ], has_more: false });
        }
        return of({});
      },
      post: (endpoint: string, body: any) => {
        posts.push({ endpoint, body });
        return of(endpoint === 'association/create' ? { id: 50, status: attachStatus } : { id: 1 });
      },
    };
    await TestBed.configureTestingModule({
      imports: [AssociationsBlockComponent],
      providers: [{ provide: ApiService, useValue: api }, provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(AssociationsBlockComponent);
    fixture.componentRef.setInput('entityType', entityType);
    fixture.componentRef.setInput('entityId', 9);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  it('renders nothing when there is nothing to show and nothing to attach', async () => {
    await render({ approved: [], pending: [], can_attach: false });
    expect(el().querySelector('.associations-block')).toBeNull();
  });

  it('lists approved playlists as links to their pages', async () => {
    await render({ approved: [association(1, 4, 'Battle themes')], pending: [], can_attach: false });
    const link = el().querySelector<HTMLAnchorElement>('.associations-approved a')!;
    expect(link.textContent?.trim()).toBe('Battle themes');
    expect(link.getAttribute('href')).toBe('/playlist/4');
    expect(el().querySelector('.association-remove')).toBeNull();
    expect(el().querySelector('.associations-open-picker')).toBeNull();
  });

  it('uses icon buttons with accessible names for attaching and detaching', async () => {
    await render({ approved: [association(1, 4, 'Mine', { can_remove: true })], pending: [], can_attach: true });
    const detach = el().querySelector<HTMLButtonElement>('.association-remove')!;
    expect(detach.getAttribute('aria-label')).toBe('Detach');
    expect(detach.querySelector('i.bi-x-lg')).not.toBeNull();
    const open = el().querySelector<HTMLButtonElement>('.associations-open-picker')!;
    expect(open.getAttribute('aria-label')).toBe('Attach a playlist');
    expect(open.querySelector('i.bi-paperclip')).not.toBeNull();

    open.click();
    fixture.detectChanges();
    const attach = el().querySelector<HTMLButtonElement>('.association-attach')!;
    expect(attach.getAttribute('aria-label')).toBe('Attach');
    expect(attach.querySelector('i.bi-check-lg')).not.toBeNull();
  });

  it('shows a detach button only where it is allowed', async () => {
    await render({ approved: [association(1, 4, 'Mine', { can_remove: true })], pending: [], can_attach: true });
    el().querySelector<HTMLButtonElement>('.association-remove')!.click();
    expect(posts).toEqual([{ endpoint: 'association/delete/1', body: {} }]);
  });

  it('shows proposals with approve and decline buttons and reloads after a decision', async () => {
    await render({ approved: [], pending: [association(7, 5, 'Proposed mix', { status: 'pending' })], can_attach: false });
    expect(el().querySelector('.associations-pending')?.textContent).toContain('Proposed mix');
    expect(el().querySelector('.associations-proposer')?.textContent).toContain('member');

    current = { approved: [association(7, 5, 'Proposed mix')], pending: [], can_attach: false };
    el().querySelector<HTMLButtonElement>('.association-approve')!.click();
    fixture.detectChanges();

    expect(posts).toEqual([{ endpoint: 'association/approve/7', body: {} }]);
    expect(el().querySelector('.associations-pending')).toBeNull();
    expect(el().querySelector('.associations-approved')?.textContent).toContain('Proposed mix');
  });

  it('declines a proposal', async () => {
    await render({ approved: [], pending: [association(7, 5, 'Proposed mix', { status: 'pending' })], can_attach: false });
    el().querySelector<HTMLButtonElement>('.association-decline')!.click();
    expect(posts).toEqual([{ endpoint: 'association/decline/7', body: {} }]);
  });

  it('offers only playlists that are not attached yet, and attaches the chosen one', async () => {
    await render({ approved: [association(1, 1, 'Already here')], pending: [], can_attach: true }, 'episode');
    el().querySelector<HTMLButtonElement>('.associations-open-picker')!.click();
    fixture.detectChanges();

    const options = Array.from(el().querySelectorAll('.associations-picker option')).map(o => o.textContent?.trim());
    expect(options).toEqual(['Choose a playlist', 'Fresh mix']);

    fixture.componentInstance.selectedPlaylistId.set(2);
    fixture.detectChanges();
    el().querySelector<HTMLButtonElement>('.association-attach')!.click();
    fixture.detectChanges();

    expect(posts).toEqual([{ endpoint: 'association/create', body: { playlist_id: 2, entity_type: 'episode', entity_id: 9 } }]);
    expect(el().querySelector('.associations-notice')?.textContent).toContain('Playlist attached.');
    expect(el().querySelector('.associations-picker')).toBeNull();
  });

  it('tells the user when the playlist waits for approval', async () => {
    await render({ approved: [], pending: [], can_attach: true });
    attachStatus = 'pending';
    el().querySelector<HTMLButtonElement>('.associations-open-picker')!.click();
    fixture.componentInstance.selectedPlaylistId.set(2);
    fixture.componentInstance.attach();
    fixture.detectChanges();
    expect(el().querySelector('.associations-notice')?.textContent).toContain('once it is approved');
  });
});
