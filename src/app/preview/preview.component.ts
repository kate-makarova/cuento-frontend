import { Component, inject, ChangeDetectionStrategy } from '@angular/core';

import { Router } from '@angular/router';
import { PreviewService } from '../services/preview.service';
import { TopicType } from '../models/Topic';
import { TopicService } from '../services/topic.service';
import { CharacterProfileComponent } from '../components/character-profile/character-profile.component';
import { EpisodeHeaderSlotDirective } from '../components/episode-header/episode-header-slot.directive';
import { CharacterSheetHeaderSlotDirective } from '../components/character-sheet-header/character-sheet-header-slot.directive';
import { WantedCharacterHeaderSlotDirective } from '../components/wanted-character-header/wanted-character-header-slot.directive';
import { SafeHtmlPipe } from '../pipes/safe-html.pipe';
import { RouterLinksDirective } from '../directives/router-links.directive';

@Component({
  selector: 'app-preview',
  host: { class: 'pun-page' },
  imports: [ CharacterProfileComponent, EpisodeHeaderSlotDirective, CharacterSheetHeaderSlotDirective, WantedCharacterHeaderSlotDirective, SafeHtmlPipe, RouterLinksDirective],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './preview.component.html',
})
export class PreviewComponent {
  previewService = inject(PreviewService);
  router = inject(Router);
  topicService = inject(TopicService);

  state = this.previewService.state;
  TopicType = TopicType;

  returnToEdit() {
    const returnUrl = this.state()?.returnUrl;
    if (returnUrl) {
      this.router.navigateByUrl(returnUrl);
    }
  }

  submitPost() {
    const payload = this.state()?.formPayload;
    if (!payload) return;
    this.topicService.createPost(payload).subscribe({
      next: () => {
        this.previewService.clear();
        const returnUrl = this.state()?.returnUrl;
        if (returnUrl) {
          this.router.navigateByUrl(returnUrl);
        }
      },
      error: (err: any) => console.error('Failed to create post', err)
    });
  }

  submitTopic() {
    const state = this.state();
    if (!state?.formPayload) return;
    const { createEndpoint, ...request } = state.formPayload;
    this.topicService.createTopic(request, createEndpoint).subscribe({
      next: (response: any) => {
        this.previewService.clear();
        if (response?.topic_id) {
          this.router.navigate(['/viewtopic', response.topic_id]);
        } else {
          this.router.navigate(['/viewforum', request.subforum_id]);
        }
      },
      error: (err: any) => console.error('Failed to create topic', err)
    });
  }
}
