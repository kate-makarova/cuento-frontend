import { Directive, OnInit, ViewContainerRef, inject, input, output } from '@angular/core';
import { Episode } from '../../models/Episode';
import { EPISODE_HEADER_OVERRIDABLE } from './episode-header.component';
import { overridableComponent, renderOverridable } from '../../runtime-templates/runtime-templates';

// Renders the forum's episode header (its custom template, if published) in place of this ng-container.
@Directive({
  selector: 'ng-container[appEpisodeHeader]',
  standalone: true,
})
export class EpisodeHeaderSlotDirective implements OnInit {
  episode = input.required<Episode | null>();
  canEdit = input(false);

  statusChanged = output<{ episode_status: number; topic_status: number }>();

  private vcr = inject(ViewContainerRef);
  private component = overridableComponent(EPISODE_HEADER_OVERRIDABLE);

  ngOnInit(): void {
    renderOverridable(this.vcr, this.component, {
      episode: this.episode,
      canEdit: this.canEdit,
    }, {
      statusChanged: event => this.statusChanged.emit(event as { episode_status: number; topic_status: number }),
    });
  }
}
