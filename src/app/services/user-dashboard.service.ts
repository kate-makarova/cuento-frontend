import { Injectable, inject } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import {
  DashboardEpisodeGroup, DashboardEpisodePage, DashboardFaction, DashboardTab, DashboardTabKind, SubforumCreatePermissions,
} from '../models/UserDashboard';
import { Topic } from '../models/Topic';

/** Data for the user dashboard page. */
@Injectable({ providedIn: 'root' })
export class UserDashboardService {
  private api = inject(ApiService);

  tabs(): Observable<DashboardTab[]> {
    return this.api.get<DashboardTab[]>('user-dashboard/tabs');
  }

  episodes(kind: DashboardTabKind, id: number, group: DashboardEpisodeGroup, page: number): Observable<DashboardEpisodePage> {
    return this.api.get<DashboardEpisodePage>(`user-dashboard/episodes/${kind}/${id}/${group}`, new HttpParams().set('page', page));
  }

  factions(characterId: number): Observable<DashboardFaction[]> {
    return this.api.get<DashboardFaction[]>(`user-dashboard/factions/${characterId}`);
  }

  /** Per subforum, the kinds of topics the user may create there; subforums with none are left out. */
  createPermissions(): Observable<SubforumCreatePermissions[]> {
    return this.api.get<SubforumCreatePermissions[]>('user-dashboard/create-permissions');
  }

  /** The first page of a subforum's topics, for the sidebar. */
  subforumTopics(subforumId: number): Observable<Topic[]> {
    return this.api.get<Topic[]>(`viewforum/${subforumId}/1`);
  }
}
