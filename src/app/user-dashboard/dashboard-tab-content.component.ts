import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { UserDashboardService } from '../services/user-dashboard.service';
import { DashboardFaction, DashboardTab, DashboardTopic } from '../models/UserDashboard';
import { LORE_TOPIC_TYPE } from '../models/FactionTopic';
import { DashboardEpisodeGroupComponent } from './dashboard-episode-group.component';
import { DashboardArcSliderComponent } from './dashboard-arc-slider.component';

interface FactionTopicRow extends DashboardTopic {
  isLore: boolean;
}

interface FactionView extends Omit<DashboardFaction, 'topics'> {
  topics: FactionTopicRow[];
  hasArcs: boolean;
  noNewEpisodes: boolean;
  noTopics: boolean;
}

/** A dashboard tab: the character's or mask's scenes, and for a character its factions. */
@Component({
  selector: 'app-dashboard-tab-content',
  standalone: true,
  imports: [RouterLink, DashboardEpisodeGroupComponent, DashboardArcSliderComponent],
  templateUrl: './dashboard-tab-content.component.html',
  styleUrl: './user-dashboard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardTabContentComponent {
  private dashboardService = inject(UserDashboardService);
  private destroyRef = inject(DestroyRef);

  tab = input.required<DashboardTab>();
  isCharacter = computed(() => this.tab().kind === 'character');

  private factionData = signal<DashboardFaction[]>([]);
  factions = computed<FactionView[]>(() => this.factionData().map(f => ({
    ...f,
    topics: f.topics.map(t => ({ ...t, isLore: t.type === LORE_TOPIC_TYPE })),
    hasArcs: f.arcs.length > 0,
    noNewEpisodes: f.new_episodes.length === 0,
    noTopics: f.topics.length === 0,
  })));
  factionsFailed = signal(false);

  private request?: Subscription;

  constructor() {
    effect(() => {
      const tab = this.tab();
      untracked(() => this.loadFactions(tab));
    });
  }

  private loadFactions(tab: DashboardTab) {
    this.request?.unsubscribe();
    this.factionData.set([]);
    this.factionsFailed.set(false);
    if (tab.kind !== 'character') return;
    this.request = this.dashboardService.factions(tab.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: factions => this.factionData.set(factions),
      error: () => this.factionsFailed.set(true),
    });
  }
}
