import { TestBed } from '@angular/core/testing';
import { ScrollNavComponent } from './scroll-nav.component';
import { PlayerService } from '../../services/player.service';
import { Playlist } from '../../models/Playlist';

describe('ScrollNavComponent', () => {
  const playlist: Playlist = {
    id: 4, name: 'Battle themes', created_by: 2, owner_name: 'member', can_edit: false, can_delete: false, can_manage_access: false,
    entries: [{ id: 1, title: null, url: 'https://x.com/1.mp3', source_site: null, position: 1, player_html: '' }],
  };

  it('moves above the floating player while it is open', () => {
    const fixture = TestBed.createComponent(ScrollNavComponent);
    const player = TestBed.inject(PlayerService);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(getComputedStyle(host).bottom).toBe('24px');

    player.open(playlist);
    fixture.detectChanges();
    expect(host.classList).toContain('scroll-nav-above-player');
    expect(getComputedStyle(host).bottom).not.toBe('24px');

    player.close();
    fixture.detectChanges();
    expect(host.classList).not.toContain('scroll-nav-above-player');
  });
});
