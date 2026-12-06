import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import { ChronologyService } from '../services/chronology.service';
import { ChronologyEventFormModalComponent } from '../components/chronology-event-form-modal/chronology-event-form-modal.component';
import { ChronologyFormModalComponent } from '../components/chronology-form-modal/chronology-form-modal.component';
import { Chronology, ChronologyEvent, ChronologyOrder } from '../models/Chronology';
import { SafeHtmlPipe } from '../pipes/safe-html.pipe';
import { RouterLinksDirective } from '../directives/router-links.directive';

/** What the event modal is open for: a new event (event null) or an existing one. */
interface EventFormTarget {
  event: ChronologyEvent | null;
}

/** A chronology rendered as a timeline, newest first unless the URL says ?order=asc. */
@Component({
  selector: 'app-chronology-timeline',
  standalone: true,
  host: { class: 'pun-page' },
  imports: [RouterLink, RouterLinksDirective, SafeHtmlPipe, ChronologyEventFormModalComponent, ChronologyFormModalComponent],
  templateUrl: './chronology-timeline.component.html',
  styleUrl: './chronology-timeline.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChronologyTimelineComponent implements OnInit {
  private chronologyService = inject(ChronologyService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  chronology = signal<Chronology | null>(null);
  events = signal<ChronologyEvent[]>([]);
  hasMore = signal(false);
  order = signal<ChronologyOrder>('desc');
  loading = signal(false);
  notFound = signal(false);
  error = signal('');
  eventForm = signal<EventFormTarget | null>(null);
  showChronologyForm = signal(false);

  private page = 1;
  /** Bumped on every reload, so a page that arrives after the order changed is dropped. */
  private generation = 0;

  canEdit = computed(() => this.chronology()?.can_edit ?? false);
  isEmpty = computed(() => !this.loading() && this.events().length === 0);

  ngOnInit() {
    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, query]) => {
        const id = Number(params.get('id'));
        this.order.set(query.get('order') === 'asc' ? 'asc' : 'desc');
        if (this.chronology()?.id !== id) this.loadChronology(id);
        this.reloadEvents(id);
      });
  }

  private loadChronology(id: number) {
    this.notFound.set(false);
    this.chronologyService.get(id).subscribe({
      next: ch => this.chronology.set(ch),
      error: () => {
        this.chronology.set(null);
        this.notFound.set(true);
      },
    });
  }

  private reloadEvents(id: number) {
    this.generation++;
    this.page = 1;
    this.events.set([]);
    this.loadEvents(id);
  }

  private loadEvents(id: number) {
    const generation = this.generation;
    this.loading.set(true);
    this.chronologyService.events(id, this.order(), this.page).subscribe({
      next: res => {
        if (generation !== this.generation) return;
        this.events.update(list => [...list, ...res.events]);
        this.hasMore.set(res.has_more);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set($localize`:@@chronologyTimeline.loadFailed:Could not load the events.`);
      },
    });
  }

  private chronologyId(): number {
    return Number(this.route.snapshot.paramMap.get('id'));
  }

  toggleOrder() {
    const next: ChronologyOrder = this.order() === 'desc' ? 'asc' : 'desc';
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { order: next === 'asc' ? 'asc' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  loadMore() {
    this.page++;
    this.loadEvents(this.chronologyId());
  }

  openEventForm(event: ChronologyEvent | null) {
    this.eventForm.set({ event });
  }

  onEventSaved() {
    this.eventForm.set(null);
    this.reloadEvents(this.chronologyId());
  }

  deleteEvent(event: ChronologyEvent) {
    if (!confirm($localize`:@@chronologyTimeline.confirmDeleteEvent:Delete this event?`)) return;
    this.chronologyService.deleteEvent(event.id).subscribe({
      next: () => this.events.update(list => list.filter(e => e.id !== event.id)),
      error: err => this.error.set(err?.error?.error ?? $localize`:@@chronologyTimeline.deleteFailed:Could not delete.`),
    });
  }

  onChronologySaved() {
    this.showChronologyForm.set(false);
    const id = this.chronologyId();
    this.loadChronology(id);
    this.reloadEvents(id);
  }

  deleteChronology() {
    const ch = this.chronology();
    if (!ch || !confirm($localize`:@@chronologyTimeline.confirmDelete:Delete this chronology and all its events?`)) return;
    this.chronologyService.delete(ch.id).subscribe({
      next: () => this.router.navigate(ch.faction_id !== null ? ['/faction', ch.faction_id] : ['/chronologies']),
      error: err => this.error.set(err?.error?.error ?? $localize`:@@chronologyTimeline.deleteFailed:Could not delete.`),
    });
  }
}
