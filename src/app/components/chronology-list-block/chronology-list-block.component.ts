import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ChronologyService } from '../../services/chronology.service';
import { ChronologyFormModalComponent } from '../chronology-form-modal/chronology-form-modal.component';
import { ChronologyListItem } from '../../models/Chronology';

/** A paged list of chronologies (all of them, or one faction's) with a create button for those allowed. */
@Component({
  selector: 'app-chronology-list-block',
  standalone: true,
  imports: [RouterLink, ChronologyFormModalComponent],
  templateUrl: './chronology-list-block.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChronologyListBlockComponent {
  private chronologyService = inject(ChronologyService);
  private router = inject(Router);

  /** Only this faction's chronologies; null lists all and shows each one's faction. */
  factionId = input<number | null>(null);

  items = signal<ChronologyListItem[]>([]);
  hasMore = signal(false);
  canCreate = signal(false);
  loaded = signal(false);
  showCreate = signal(false);

  private page = 1;

  constructor() {
    effect(() => {
      const factionId = this.factionId();
      untracked(() => this.reload(factionId));
    });
  }

  private reload(factionId: number | null) {
    this.page = 1;
    this.items.set([]);
    this.loaded.set(false);
    this.load(factionId);
  }

  private load(factionId: number | null) {
    this.chronologyService.list(this.page, factionId).subscribe({
      next: res => {
        this.items.update(list => [...list, ...res.chronologies]);
        this.hasMore.set(res.has_more);
        this.canCreate.set(res.can_create);
        this.loaded.set(true);
      },
      error: () => this.loaded.set(true),
    });
  }

  loadMore() {
    this.page++;
    this.load(this.factionId());
  }

  onCreated(id: number) {
    this.showCreate.set(false);
    this.router.navigate(['/chronology', id]);
  }
}
