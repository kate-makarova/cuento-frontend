import { ChangeDetectionStrategy, Component, ElementRef, computed, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DashboardArc } from '../models/UserDashboard';

/** A faction's active plot arcs as a horizontal slider of hero cards. */
@Component({
  selector: 'app-dashboard-arc-slider',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './dashboard-arc-slider.component.html',
  styleUrl: './user-dashboard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardArcSliderComponent {
  arcs = input.required<DashboardArc[]>();

  private track = viewChild<ElementRef<HTMLElement>>('track');
  cards = computed(() => this.arcs().map(arc => ({
    ...arc,
    gameMasterNames: arc.game_masters.join(', '),
    hasGameMasters: arc.game_masters.length > 0,
  })));
  hasSeveral = computed(() => this.arcs().length > 1);

  /** Scrolls by most of the visible width, so one card of the previous view stays in sight. */
  scroll(direction: -1 | 1) {
    const track = this.track()?.nativeElement;
    track?.scrollBy({ left: direction * track.clientWidth * 0.9, behavior: 'smooth' });
  }
}
