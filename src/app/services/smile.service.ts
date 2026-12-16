import { Injectable, inject } from '@angular/core';
import { Observable, map, of, switchMap, tap } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { Smile, SmileTree, SmileVersion, UploadedSmile } from '../models/Smile';

const CACHE_KEY = 'smiles';

interface SmileCache {
  userId: number;
  tree: SmileTree;
}

/**
 * True when `next` is the version right after `cached` caused only by the user's own write: the forum-wide
 * part is unchanged and the user's part went up by exactly one. Anything else (an admin change, a write from
 * another device) means the cached tree may be missing changes.
 */
export function isOwnNextVersion(cached: string, next: string): boolean {
  const [cachedGlobal, cachedOwn] = cached.split('.');
  const [nextGlobal, nextOwn] = next.split('.');
  return cachedGlobal === nextGlobal && cachedOwn !== undefined && Number(nextOwn) === Number(cachedOwn) + 1;
}

/** All smile ids in picker order: each admin category, then the uploaded section. */
export function smileOrder(tree: Pick<SmileTree, 'categories' | 'uploaded'>): number[] {
  return [...tree.categories.flatMap(c => c.smiles), ...tree.uploaded].map(s => s.id);
}

/**
 * Loads the smile picker's tree and keeps a copy in localStorage. The copy is reused while its version
 * matches the server's; the user's own uploads, deletes and reorders update it in place.
 */
@Injectable({ providedIn: 'root' })
export class SmileService {
  private apiService = inject(ApiService);
  private authService = inject(AuthService);

  /** The cached tree when the server still has the same version, otherwise a fresh one, which replaces the cache. */
  load(): Observable<SmileTree> {
    const cached = this.readCache();
    if (!cached) return this.fetch();
    return this.apiService.get<SmileVersion>('smiles/version').pipe(
      switchMap(({ version }) => version === cached.version ? of(cached) : this.fetch()),
    );
  }

  /** Uploads a smile for the current user and adds it to the end of the cached uploaded section. */
  upload(file: File): Observable<Smile> {
    const formData = new FormData();
    formData.append('file', file);
    return this.apiService.postForm<UploadedSmile>('smile/upload', formData).pipe(
      map(({ version, ...smile }) => {
        this.updateCache(version, tree => ({ ...tree, uploaded: [...tree.uploaded, smile] }));
        return smile;
      }),
    );
  }

  /** Deletes one of the current user's smiles and drops it from the cache. */
  delete(id: number): Observable<void> {
    return this.apiService.get<SmileVersion>(`smile/delete/${id}`).pipe(
      tap(({ version }) => this.updateCache(version, tree => ({ ...tree, uploaded: tree.uploaded.filter(s => s.id !== id) }))),
      map(() => undefined),
    );
  }

  /** Saves the order of every section and rewrites the cache with it. */
  saveOrder(categories: SmileTree['categories'], uploaded: Smile[]): Observable<void> {
    return this.apiService.post<SmileVersion>('smile/order', { smile_ids: smileOrder({ categories, uploaded }) }).pipe(
      tap(({ version }) => this.updateCache(version, tree => ({ ...tree, categories, uploaded }))),
      map(() => undefined),
    );
  }

  private fetch(): Observable<SmileTree> {
    return this.apiService.get<SmileTree>('smiles').pipe(tap(tree => this.writeCache(tree)));
  }

  /** Applies the user's own write to the cache, or drops the cache when other changes happened meanwhile. */
  private updateCache(version: string, change: (tree: SmileTree) => SmileTree) {
    const cached = this.readCache();
    if (!cached) return;
    if (isOwnNextVersion(cached.version, version)) {
      this.writeCache({ ...change(cached), version });
    } else {
      localStorage.removeItem(CACHE_KEY);
    }
  }

  private readCache(): SmileTree | null {
    try {
      const cache = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as SmileCache | null;
      if (cache?.userId !== this.userId() || typeof cache.tree?.version !== 'string') return null;
      return cache.tree;
    } catch {
      return null;
    }
  }

  private writeCache(tree: SmileTree) {
    const cache: SmileCache = { userId: this.userId(), tree };
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {
      // Storage full or disabled: the picker still works, it just fetches every time.
    }
  }

  private userId(): number {
    return this.authService.currentUser()?.id ?? 0;
  }
}
