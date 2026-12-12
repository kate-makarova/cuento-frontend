import { Injectable, inject } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import {
  AssociationRequest,
  AssociationStatus,
  AssociationTargetType,
  MyPlaylistPage,
  Playlist,
  PlaylistEntry,
  PlaylistEntriesRequest,
  PlaylistEntryRequest,
  TargetAssociations,
} from '../models/Playlist';
import { NotificationData, NotificationPlaylist } from '../models/event';

/** The name a track is shown under: its title, or else the file name from its link. */
export function trackLabel(entry: PlaylistEntry): string {
  if (entry.title) return entry.title;
  try {
    const file = new URL(entry.url).pathname.split('/').pop();
    return file ? decodeURIComponent(file) : entry.url;
  } catch {
    return entry.url;
  }
}

/** The router link of an association target's page, or null when it has no page. */
export function associationTargetLink(type: AssociationTargetType, entityId: number, topicId: number | null): (string | number)[] | null {
  if (type === 'character') return ['/character', entityId];
  return topicId ? ['/viewtopic', topicId] : null;
}

/** Where a playlist notification leads: the page of its character, wanted character or scene. Null for other notifications. */
export function playlistNotificationLink(n: NotificationData): (string | number)[] | null {
  if (n.type !== 'playlist_proposal' && n.type !== 'playlist_added') return null;
  const data = n.data as NotificationPlaylist | null;
  return data ? associationTargetLink(data.entity_type, data.entity_id, data.topic_id) : null;
}

export const ASSOCIATION_STATUS_LABELS: Record<AssociationStatus, string> = {
  pending: $localize`:@@playlist.statusPending:Waiting for approval`,
  approved: $localize`:@@playlist.statusApproved:Approved`,
  declined: $localize`:@@playlist.statusDeclined:Declined`,
};

@Injectable({ providedIn: 'root' })
export class PlaylistService {
  private api = inject(ApiService);

  mine(page: number): Observable<MyPlaylistPage> {
    return this.api.get<MyPlaylistPage>('playlists/mine', new HttpParams().set('page', page));
  }

  get(id: number): Observable<Playlist> {
    return this.api.get<Playlist>(`playlist/${id}`);
  }

  create(name: string): Observable<{ id: number }> {
    return this.api.post<{ id: number }>('playlist/create', { name });
  }

  rename(id: number, name: string): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`playlist/update/${id}`, { name });
  }

  delete(id: number): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`playlist/delete/${id}`, {});
  }

  /** Adds the tracks in order; the server adds all of them or none. */
  addEntries(playlistId: number, req: PlaylistEntriesRequest): Observable<{ added: number }> {
    return this.api.post<{ added: number }>(`playlist/${playlistId}/entry/create`, req);
  }

  updateEntry(entryId: number, req: PlaylistEntryRequest): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`playlist-entry/update/${entryId}`, req);
  }

  deleteEntry(entryId: number): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`playlist-entry/delete/${entryId}`, {});
  }

  moveEntry(entryId: number, direction: 'up' | 'down'): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`playlist-entry/move/${entryId}`, { direction });
  }

  associations(type: AssociationTargetType, entityId: number): Observable<TargetAssociations> {
    return this.api.get<TargetAssociations>(`associations/${type}/${entityId}`);
  }

  attach(req: AssociationRequest): Observable<{ id: number; status: AssociationStatus }> {
    return this.api.post<{ id: number; status: AssociationStatus }>('association/create', req);
  }

  approve(associationId: number): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`association/approve/${associationId}`, {});
  }

  decline(associationId: number): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`association/decline/${associationId}`, {});
  }

  removeAssociation(associationId: number): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`association/delete/${associationId}`, {});
  }
}
