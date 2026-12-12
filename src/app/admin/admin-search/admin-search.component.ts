import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { ApiService } from '../../services/api.service';

export interface SonicCursorItem {
  bucket: string;
  last_id: number | null;
  date_ingested: string | null;
  date_ingested_localized?: string | null;
  current_max_id: number;
}

@Component({
  selector: 'app-admin-search',
  host: { class: 'pun-page' },
  standalone: true,
  imports: [],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './admin-search.component.html',
})
export class AdminSearchComponent implements OnInit {
  private apiService = inject(ApiService);

  cursors = signal<SonicCursorItem[]>([]);
  busy = signal<Set<string>>(new Set());

  ngOnInit() {
    this.loadCursors();
  }

  private loadCursors() {
    this.apiService.get<SonicCursorItem[]>('admin/sonic/cursors').subscribe({
      next: (data) => this.cursors.set(data),
      error: (err) => console.error('Failed to load sonic cursors', err)
    });
  }

  isOutOfSync(item: SonicCursorItem): boolean {
    return item.last_id !== item.current_max_id;
  }

  sync(item: SonicCursorItem) {
    this.markBusy(item.bucket);
    this.apiService.post(`admin/sonic/catchup/${item.bucket}`, {}).subscribe({
      next: () => {
        this.cursors.update(list =>
          list.map(c => c.bucket === item.bucket ? { ...c, last_id: c.current_max_id } : c)
        );
        this.clearBusy(item.bucket);
      },
      error: (err) => {
        console.error('Failed to sync bucket', item.bucket, err);
        this.clearBusy(item.bucket);
      }
    });
  }

  rebuild(item: SonicCursorItem) {
    if (!confirm($localize`:@@adminSearch.confirmRebuild:Rebuild this search index? Search in it stays incomplete until the rebuild finishes.`)) return;
    this.markBusy(item.bucket);
    this.apiService.post(`admin/sonic/rebuild/${item.bucket}`, {}).subscribe({
      next: () => {
        this.clearBusy(item.bucket);
        this.loadCursors();
      },
      error: (err) => {
        console.error('Failed to rebuild bucket', item.bucket, err);
        this.clearBusy(item.bucket);
      }
    });
  }

  isBusy(bucket: string): boolean {
    return this.busy().has(bucket);
  }

  private markBusy(bucket: string) {
    this.busy.update(s => new Set(s).add(bucket));
  }

  private clearBusy(bucket: string) {
    this.busy.update(s => { const next = new Set(s); next.delete(bucket); return next; });
  }
}
