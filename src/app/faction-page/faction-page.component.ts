import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ChronologyService } from '../services/chronology.service';
import { ChronologyListBlockComponent } from '../components/chronology-list-block/chronology-list-block.component';
import { FactionPage } from '../models/Chronology';
import { SafeHtmlPipe } from '../pipes/safe-html.pipe';
import { RouterLinksDirective } from '../directives/router-links.directive';

const FACTION_PENDING = 2;

/** A faction's public page: its description and its chronologies. */
@Component({
  selector: 'app-faction-page',
  standalone: true,
  host: { class: 'pun-page' },
  imports: [RouterLink, RouterLinksDirective, SafeHtmlPipe, ChronologyListBlockComponent],
  templateUrl: './faction-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FactionPageComponent implements OnInit {
  private chronologyService = inject(ChronologyService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  faction = signal<FactionPage | null>(null);
  isPending = signal(false);
  notFound = signal(false);

  ngOnInit() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.load(Number(params.get('id')));
    });
  }

  private load(id: number) {
    this.notFound.set(false);
    this.chronologyService.factionPage(id).subscribe({
      next: res => {
        this.faction.set(res.faction);
        this.isPending.set(res.faction.faction_status === FACTION_PENDING);
      },
      error: () => {
        this.faction.set(null);
        this.notFound.set(true);
      },
    });
  }
}
