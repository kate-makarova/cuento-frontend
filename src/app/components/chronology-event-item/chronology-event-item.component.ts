import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChronologyEvent } from '../../models/Chronology';
import { SafeHtmlPipe } from '../../pipes/safe-html.pipe';
import { RouterLinksDirective } from '../../directives/router-links.directive';

/**
 * One timeline entry: an event, or an event group shown as a collapsed spoiler holding its
 * nested events (rendered with this same component). Actions only show in edit mode and are
 * passed up to the timeline, which owns the modals.
 */
@Component({
  selector: 'li[appChronologyEventItem]',
  standalone: true,
  host: { class: 'chronology-event', '[class.chronology-event-group]': 'event().is_event_group' },
  imports: [RouterLink, RouterLinksDirective, SafeHtmlPipe],
  templateUrl: './chronology-event-item.component.html',
  styleUrl: './chronology-event-item.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChronologyEventItemComponent {
  event = input.required<ChronologyEvent>();
  editMode = input(false);
  openGroups = input<ReadonlySet<number>>(new Set());

  edit = output<ChronologyEvent>();
  remove = output<ChronologyEvent>();
  addNested = output<ChronologyEvent>();
  toggle = output<number>();

  isOpen = computed(() => this.openGroups().has(this.event().id));
  isEmptyGroup = computed(() => this.event().children.length === 0);
}
