import { Component, HostListener, signal, ChangeDetectionStrategy, inject } from '@angular/core';
import { PlayerService } from '../../services/player.service';

@Component({
  selector: 'app-scroll-nav',
  templateUrl: './scroll-nav.component.html',
  styleUrl: './scroll-nav.component.css',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  host: {
    '[class.scroll-nav-above-player]': 'player.isOpen()',
    style: 'position:fixed;right:16px;display:flex;flex-direction:column;gap:6px;z-index:100;pointer-events:none',
  },
})
export class ScrollNavComponent {
  protected player = inject(PlayerService);
  showUp = signal(false);
  showDown = signal(true);

  @HostListener('window:scroll')
  onScroll() {
    const scrollTop = window.scrollY;
    const scrollBottom = scrollTop + window.innerHeight;
    const docHeight = document.documentElement.scrollHeight;

    this.showUp.set(scrollTop > 250);
    this.showDown.set(scrollBottom < docHeight - 250);
  }

  scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  scrollToBottom() {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
  }
}
