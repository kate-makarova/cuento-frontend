import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ChronologyService } from '../services/chronology.service';
import { ChronologyListBlockComponent } from '../components/chronology-list-block/chronology-list-block.component';
import { FactionPage } from '../models/Chronology';
import { SafeHtmlPipe } from '../pipes/safe-html.pipe';
import { RouterLinksDirective } from '../directives/router-links.directive';
import { EntityAccessComponent } from '../components/entity-access/entity-access.component';
import { FactionEditModalComponent } from '../components/faction-edit-modal/faction-edit-modal.component';
import { FactionTopicsBlockComponent } from '../components/faction-topics-block/faction-topics-block.component';
import { EntityAccessFlags } from '../models/Permission';

const FACTION_PENDING = 2;

/** A faction's public page: its description, its chronologies and its linked topics. */
@Component({
  selector: 'app-faction-page',
  standalone: true,
  host: { class: 'pun-page' },
  imports: [RouterLink, RouterLinksDirective, SafeHtmlPipe, ChronologyListBlockComponent, EntityAccessComponent, FactionEditModalComponent, FactionTopicsBlockComponent],
  templateUrl: './faction-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FactionPageComponent implements OnInit {
  private chronologyService = inject(ChronologyService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  faction = signal<FactionPage | null>(null);
  access = signal<EntityAccessFlags | null>(null);
  isPending = signal(false);
  notFound = signal(false);
  editing = signal(false);
  canEditTopics = computed(() => this.access()?.can_edit ?? false);
  private factionId = 0;

  ngOnInit() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.load(Number(params.get('id')));
    });
  }

  onSaved() {
    this.editing.set(false);
    this.load(this.factionId);
  }

  private load(id: number) {
    this.factionId = id;
    this.notFound.set(false);
    this.chronologyService.factionPage(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.faction.set(res.faction);
        this.access.set(res.access);
        this.isPending.set(res.faction.faction_status === FACTION_PENDING);
      },
      error: () => {
        this.faction.set(null);
        this.access.set(null);
        this.notFound.set(true);
      },
    });
  }
}
