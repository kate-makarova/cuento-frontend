import { Injectable, inject } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { FactionTopic, FactionTopicPage } from '../models/FactionTopic';

/** General and lore topics linked to a faction. */
@Injectable({ providedIn: 'root' })
export class FactionTopicService {
  private api = inject(ApiService);

  list(factionId: number, page: number): Observable<FactionTopicPage> {
    return this.api.get<FactionTopicPage>(`faction/${factionId}/topics`, new HttpParams().set('page', page));
  }

  searchCandidates(factionId: number, term: string): Observable<FactionTopic[]> {
    return this.api.get<FactionTopic[]>(`faction/${factionId}/topic-candidates/${encodeURIComponent(term)}`);
  }

  link(factionId: number, topicId: number): Observable<unknown> {
    return this.api.post(`faction/${factionId}/topics/add`, { topic_id: topicId });
  }

  unlink(factionId: number, topicId: number): Observable<unknown> {
    return this.api.post(`faction/${factionId}/topics/delete/${topicId}`, {});
  }
}
