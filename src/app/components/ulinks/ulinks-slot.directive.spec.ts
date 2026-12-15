import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { UlinksSlotDirective } from './ulinks-slot.directive';
import { RUNTIME_TEMPLATES, RuntimeTemplateRegistry } from '../../runtime-templates/runtime-templates';
import { AuthService } from '../../services/auth.service';
import { BoardService } from '../../services/board.service';
import { Board } from '../../models/Board';

@Component({
  standalone: true,
  imports: [UlinksSlotDirective],
  template: `@if (shown()) { <div id="pun-ulinks" class="section" app-ulinks></div> }`,
})
class HeaderLikeComponent {
  shown = signal(true);
}

interface Options {
  templates?: Record<string, string>;
  authenticated?: boolean;
  board?: Partial<Board>;
}

function render({ templates = {}, authenticated = false, board }: Options = {}) {
  TestBed.configureTestingModule({
    imports: [HeaderLikeComponent],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: RUNTIME_TEMPLATES, useValue: new RuntimeTemplateRegistry(templates) },
    ],
  });
  if (authenticated) {
    TestBed.inject(AuthService).currentUser.set({ id: 5 } as never);
  }
  if (board) {
    const boardService = TestBed.inject(BoardService);
    boardService.loadBoard();
    TestBed.inject(HttpTestingController)
      .expectOne(req => req.url.endsWith('board/info'))
      .flush({ ...boardService.board(), ...board });
  }
  const fixture = TestBed.createComponent(HeaderLikeComponent);
  fixture.detectChanges();
  return fixture;
}

function ulinksElement(root: HTMLElement): HTMLElement {
  return root.querySelector('#pun-ulinks') as HTMLElement;
}

function linkIds(root: HTMLElement): string[] {
  return Array.from(ulinksElement(root).querySelectorAll('li')).map(li => li.id);
}

const autoArchiveAndShopOn: Partial<Board> = {
  auto_archiving_show_page_link: 'y',
  features: { currency: 1 },
};

describe('UlinksSlotDirective', () => {
  beforeAll(async () => {
    await import('@angular/compiler');
  });

  it('renders the default ulinks inside the page element, keeping its id and class', () => {
    const host = ulinksElement(render().nativeElement);

    expect(host).not.toBeNull();
    expect(host.classList).toContain('section');
    expect(host.querySelector('#h-characters a')?.textContent?.trim()).toBe('Character List');
    expect(host.children.length).toBe(1); // only the default's ul, no extra host element
  });

  it('renders the published custom template instead of the default', () => {
    const host = ulinksElement(render({
      templates: { ulinks: '<ul class="custom-ulinks"><li><a routerLink="/user-list">People</a></li></ul>' },
    }).nativeElement);

    expect(host.querySelector('.custom-ulinks a')?.textContent).toBe('People');
    expect(host.querySelector('#h-characters')).toBeNull();
  });

  it('shows auto archive and shop links to signed-in users when both are enabled', () => {
    const ids = linkIds(render({ authenticated: true, board: autoArchiveAndShopOn }).nativeElement);

    expect(ids).toContain('h-auto-archive');
    expect(ids).toContain('h-shop');
  });

  it('hides auto archive and shop links from guests even when enabled', () => {
    const ids = linkIds(render({ board: autoArchiveAndShopOn }).nativeElement);

    expect(ids).not.toContain('h-auto-archive');
    expect(ids).not.toContain('h-shop');
  });

  it('hides auto archive and shop links when they are disabled', () => {
    const ids = linkIds(render({
      authenticated: true,
      board: { auto_archiving_show_page_link: 'n', features: { currency: 0 } },
    }).nativeElement);

    expect(ids).not.toContain('h-auto-archive');
    expect(ids).not.toContain('h-shop');
    expect(ids).toContain('h-absences');
  });

  it('removes the ulinks when the page element goes away', () => {
    const fixture = render({ templates: { ulinks: '<p class="custom-ulinks">x</p>' } });
    fixture.componentInstance.shown.set(false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.custom-ulinks')).toBeNull();
    expect(document.querySelector('.custom-ulinks')).toBeNull();
  });
});
