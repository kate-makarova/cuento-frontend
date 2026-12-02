import { Component, inject, input, computed, ChangeDetectionStrategy } from '@angular/core';

import { RouterLink } from '@angular/router';
import { NotificationService } from '../../services/notification.service';
import { UserShort } from '../../models/UserShort';

@Component({
  selector: 'app-topic-read-by',
  imports: [ RouterLink],
  templateUrl: './topic-read-by.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
})
export class TopicReadByComponent {
  private notificationService = inject(NotificationService);

  topicId = input<number | undefined>();

  // The latest list may still belong to the topic the user just left.
  users = computed<UserShort[]>(() => {
    const update = this.notificationService.topicViewers();
    return update && update.topic_id === this.topicId() ? update.data : [];
  });
}
