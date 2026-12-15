import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { UserDashboardService } from '../services/user-dashboard.service';
import { DashboardEpisode, DashboardEpisodeGroup, DashboardTabKind } from '../models/UserDashboard';

/** One group of a character's or mask's scenes; collapsible groups load when first opened. */
@Component({
  selector: 'app-dashboard-episode-group',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './dashboard-episode-group.component.html',
  styleUrl: './user-dashboard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardEpisodeGroupComponent {
  private dashboardService = inject(UserDashboardService);
  private destroyRef = inject(DestroyRef);

  kind = input.required<DashboardTabKind>();
  ownerId = input.required<number>();
  group = input.required<DashboardEpisodeGroup>();
  collapsible = input(false);

  private expanded = signal(false);
  isOpen = computed(() => !this.collapsible() || this.expanded());
  episodes = signal<DashboardEpisode[]>([]);
  hasMore = signal(false);
  loaded = signal(false);
  failed = signal(false);
  isEmpty = computed(() => this.loaded() && this.episodes().length === 0);

  private page = 1;
  private request?: Subscription;

  constructor() {
    effect(() => {
      this.kind();
      this.ownerId();
      untracked(() => this.reset());
    });
  }

  toggle() {
    this.expanded.update(open => !open);
    if (this.expanded() && !this.loaded()) this.load();
  }

  loadMore() {
    this.page++;
    this.load();
  }

  private reset() {
    this.request?.unsubscribe();
    this.page = 1;
    this.expanded.set(false);
    this.episodes.set([]);
    this.hasMore.set(false);
    this.loaded.set(false);
    this.failed.set(false);
    if (this.isOpen()) this.load();
  }

  private load() {
    this.request?.unsubscribe();
    this.failed.set(false);
    this.request = this.dashboardService.episodes(this.kind(), this.ownerId(), this.group(), this.page)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.episodes.update(list => this.page === 1 ? res.episodes : [...list, ...res.episodes]);
          this.hasMore.set(res.has_more);
          this.loaded.set(true);
        },
        error: () => this.failed.set(true),
      });
  }
}
