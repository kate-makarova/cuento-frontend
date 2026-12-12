import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, timeout } from 'rxjs';

const OEMBED_URL = 'https://soundcloud.com/oembed';
/** The links the server accepts as SoundCloud tracks (bb_codes.go soundcloudRe); nothing else is sent to SoundCloud. */
const SOUNDCLOUD_LINK = /^https?:\/\/soundcloud\.com\//i;
const TIMEOUT_MS = 5000;
/** The track title column's length. */
export const MAX_TRACK_TITLE_LENGTH = 255;

/**
 * Looks up a SoundCloud track's title ("Track by Artist") through SoundCloud's public oEmbed endpoint,
 * so the playlist editor can prefill it. Answers null on any failure; successful answers are kept per link.
 */
@Injectable({ providedIn: 'root' })
export class SoundCloudTitleService {
  /** Built on HttpBackend to skip the app's interceptors: they would send the user's token to SoundCloud. */
  private http = new HttpClient(inject(HttpBackend));
  private titles = new Map<string, Observable<string | null>>();

  fetchTitle(url: string): Observable<string | null> {
    const link = url.trim();
    if (!SOUNDCLOUD_LINK.test(link)) return of(null);
    let title = this.titles.get(link);
    if (!title) {
      title = this.http.get<{ title?: unknown }>(OEMBED_URL, { params: { format: 'json', url: link } }).pipe(
        timeout(TIMEOUT_MS),
        map(r => (typeof r.title === 'string' && r.title.trim()) ? r.title.trim().slice(0, MAX_TRACK_TITLE_LENGTH) : null),
        catchError(() => {
          this.titles.delete(link);
          return of(null);
        }),
        shareReplay(1),
      );
      this.titles.set(link, title);
    }
    return title;
  }
}
