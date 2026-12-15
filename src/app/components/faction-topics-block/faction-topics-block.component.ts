import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime, switchMap } from 'rxjs';
import { FactionTopicService } from '../../services/faction-topic.service';
import { FactionTopic, LORE_TOPIC_TYPE } from '../../models/FactionTopic';

/** A topic row as the list shows it. */
interface FactionTopicRow extends FactionTopic {
  isLore: boolean;
}

/** The general and lore topics linked to a faction; editors can link and unlink topics. */
@Component({
  selector: 'app-faction-topics-block',
  standalone: true,
  imports: [RouterLink, FormsModule],
  templateUrl: './faction-topics-block.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FactionTopicsBlockComponent {
  private factionTopicService = inject(FactionTopicService);
  private destroyRef = inject(DestroyRef);

  factionId = input.required<number>();
  canEdit = input(false);

  private items = signal<FactionTopic[]>([]);
  rows = computed<FactionTopicRow[]>(() => this.items().map(t => ({ ...t, isLore: t.type === LORE_TOPIC_TYPE })));
  hasMore = signal(false);
  loaded = signal(false);
  isEmpty = computed(() => this.loaded() && this.items().length === 0);
  term = signal('');
  suggestions = signal<FactionTopic[]>([]);
  error = signal<string | null>(null);

  private page = 1;
  private search = new Subject<string>();

  constructor() {
    effect(() => {
      const factionId = this.factionId();
      untracked(() => this.reload(factionId));
    });
    this.search.pipe(
      debounceTime(250),
      switchMap(term => this.factionTopicService.searchCandidates(this.factionId(), term)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({ next: items => this.suggestions.set(items), error: () => this.suggestions.set([]) });
  }

  onTerm(term: string) {
    this.term.set(term);
    const trimmed = term.trim();
    if (trimmed) this.search.next(trimmed);
    else this.suggestions.set([]);
  }

  add(topic: FactionTopic) {
    this.error.set(null);
    this.term.set('');
    this.suggestions.set([]);
    this.factionTopicService.link(this.factionId(), topic.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.reload(this.factionId()),
      error: err => this.showError(err),
    });
  }

  remove(topic: FactionTopic) {
    this.error.set(null);
    this.factionTopicService.unlink(this.factionId(), topic.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.items.update(list => list.filter(t => t.id !== topic.id)),
      error: err => this.showError(err),
    });
  }

  loadMore() {
    this.page++;
    this.load(this.factionId());
  }

  private reload(factionId: number) {
    this.page = 1;
    this.items.set([]);
    this.loaded.set(false);
    this.load(factionId);
  }

  private load(factionId: number) {
    this.factionTopicService.list(factionId, this.page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.items.update(list => [...list, ...res.topics]);
        this.hasMore.set(res.has_more);
        this.loaded.set(true);
      },
      error: () => this.loaded.set(true),
    });
  }

  private showError(err: { error?: { error?: string } }) {
    this.error.set(err?.error?.error ?? $localize`:@@factionTopics.saveFailed:Could not save. Please try again.`);
  }
}
