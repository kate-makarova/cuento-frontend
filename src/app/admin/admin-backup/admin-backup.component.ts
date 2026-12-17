import { Component, inject, signal, computed, OnInit, ChangeDetectionStrategy, DestroyRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ApiService } from '../../services/api.service';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../services/auth.service';
import { environment } from '../../../environments/environment';
import { saveBlob } from '../../utils/save-blob';
import { formatBytes } from '../../utils/format-bytes';

type DownloadState = 'idle' | 'loading' | 'error';
type RestoreState = 'idle' | 'loading' | 'success' | 'error';
type SaveState = 'idle' | 'loading' | 'success' | 'error';
type TriggerState = 'idle' | 'loading' | 'success' | 'error';

export interface FilesArchiveStatus {
  exists: boolean;
  running: boolean;
  created_at?: string;
  file_name?: string;
  size_bytes: number;
  stale: boolean;
  error?: string;
}

// How often the files archive status is reloaded while it is being generated.
export const FILES_ARCHIVE_POLL_MS = 3000;

interface GDriveBackupFile {
  id: string;
  name: string;
  created_time: string;
  created_time_localized?: string;
}

interface GDriveSettings {
  client_id: string;
  client_secret: string;
  refresh_token: string;
  enabled: boolean;
  frequency: 'daily' | 'weekly' | 'monthly';
  keep: number;
  folder_id: string;
  last_run: string | null;
  last_run_localized?: string | null;
  backups: GDriveBackupFile[];
}

@Component({
  selector: 'app-admin-backup',
  host: { class: 'pun-page' },
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './admin-backup.component.html',
  styleUrl: './admin-backup.component.css',
})
export class AdminBackupComponent implements OnInit {
  private http = inject(HttpClient);
  private apiService = inject(ApiService);
  private authService = inject(AuthService);
  private destroyRef = inject(DestroyRef);

  downloadState = signal<DownloadState>('idle');
  restoreState = signal<RestoreState>('idle');
  showConfirmModal = false;
  private pendingFile: File | null = null;

  gdrive = signal<GDriveSettings>({
    client_id: '',
    client_secret: '',
    refresh_token: '',
    enabled: false,
    frequency: 'daily',
    keep: 5,
    folder_id: '',
    last_run: null,
    backups: [],
  });
  gdriveLoaded = signal(false);
  gdriveSaveState = signal<SaveState>('idle');
  gdriveTriggerState = signal<TriggerState>('idle');

  filesArchive = signal<FilesArchiveStatus | null>(null);
  filesArchiveStartFailed = signal(false);
  filesArchiveDownloadState = signal<DownloadState>('idle');
  filesArchiveDownloading = computed(() => this.filesArchiveDownloadState() === 'loading');
  filesArchiveDownloadFailed = computed(() => this.filesArchiveDownloadState() === 'error');
  filesArchiveBusy = computed(() => this.filesArchive()?.running === true || this.filesArchiveDownloading());
  filesArchiveShowNone = computed(() => {
    const status = this.filesArchive();
    return !!status && !status.exists && !status.running;
  });
  // The stale warning and the last failure describe a finished run, so they wait while one runs.
  filesArchiveShowStale = computed(() => {
    const status = this.filesArchive();
    return !!status && status.stale && !status.running;
  });
  filesArchiveFailure = computed(() => {
    const status = this.filesArchive();
    return status && !status.running ? status.error ?? '' : '';
  });
  filesArchiveSize = computed(() => {
    const status = this.filesArchive();
    return status?.exists ? formatBytes(status.size_bytes) : '';
  });
  private filesArchivePoll: ReturnType<typeof setTimeout> | undefined;

  ngOnInit() {
    this.loadGDriveSettings();
    this.loadFilesArchive();
    this.destroyRef.onDestroy(() => clearTimeout(this.filesArchivePoll));
  }

  private loadFilesArchive() {
    this.apiService.get<FilesArchiveStatus>('admin/backup/files')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (status) => {
          this.filesArchive.set(status);
          this.pollFilesArchiveWhileRunning();
        },
        // A failed reload during a run is retried, so the page does not stay on "Generating".
        error: () => this.pollFilesArchiveWhileRunning(),
      });
  }

  private pollFilesArchiveWhileRunning() {
    clearTimeout(this.filesArchivePoll);
    if (this.filesArchive()?.running) {
      this.filesArchivePoll = setTimeout(() => this.loadFilesArchive(), FILES_ARCHIVE_POLL_MS);
    }
  }

  generateFilesArchive() {
    this.filesArchiveStartFailed.set(false);
    this.apiService.post('admin/backup/files', {})
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadFilesArchive(),
        error: () => {
          this.filesArchiveStartFailed.set(true);
          this.loadFilesArchive();
        },
      });
  }

  downloadFilesArchive() {
    const status = this.filesArchive();
    if (!status?.exists || !status.file_name) return;
    const fileName = status.file_name;
    this.filesArchiveDownloadState.set('loading');
    this.apiService.getBlob('admin/backup/files/download')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          saveBlob(blob, fileName);
          this.filesArchiveDownloadState.set('idle');
        },
        error: () => this.filesArchiveDownloadState.set('error'),
      });
  }

  private loadGDriveSettings() {
    this.apiService.get<GDriveSettings>('admin/backup/gdrive').subscribe({
      next: (s) => {
        this.gdrive.set(s);
        this.gdriveLoaded.set(true);
      },
      error: () => this.gdriveLoaded.set(true),
    });
  }

  updateGdrive<K extends keyof GDriveSettings>(key: K, value: GDriveSettings[K]) {
    this.gdrive.update(s => ({ ...s, [key]: value }));
  }

  saveGDriveSettings() {
    this.gdriveSaveState.set('loading');
    const s = this.gdrive();
    this.apiService.post('admin/backup/gdrive', {
      client_id: s.client_id,
      client_secret: s.client_secret,
      refresh_token: s.refresh_token,
      enabled: s.enabled,
      frequency: s.frequency,
      keep: s.keep,
      folder_id: s.folder_id,
    }).subscribe({
      next: () => {
        this.gdriveSaveState.set('success');
        setTimeout(() => this.gdriveSaveState.set('idle'), 3000);
      },
      error: () => {
        this.gdriveSaveState.set('error');
        setTimeout(() => this.gdriveSaveState.set('idle'), 3000);
      },
    });
  }

  triggerGDriveBackup() {
    this.gdriveTriggerState.set('loading');
    this.apiService.post<{ message: string }>('admin/backup/gdrive/trigger', {}).subscribe({
      next: () => {
        this.gdriveTriggerState.set('success');
        setTimeout(() => {
          this.gdriveTriggerState.set('idle');
          this.loadGDriveSettings();
        }, 3000);
      },
      error: () => {
        this.gdriveTriggerState.set('error');
        setTimeout(() => this.gdriveTriggerState.set('idle'), 3000);
      },
    });
  }

  downloadGDriveFile(fileId: string, filename: string) {
    this.apiService.getBlob(`admin/backup/gdrive/download/${fileId}`).subscribe({
      next: (blob) => saveBlob(blob, filename),
      error: () => alert($localize`:@@admin.backup.gdriveDownloadError:Failed to download backup file.`),
    });
  }

  downloadBackup() {
    this.downloadState.set('loading');
    this.apiService.getBlob('admin/backup').subscribe({
      next: (blob) => {
        const date = new Date().toISOString().slice(0, 19).replace(/[:T]/g, (c) => c === 'T' ? '_' : '-');
        saveBlob(blob, `backup_${date}.sql`);
        this.downloadState.set('idle');
      },
      error: () => this.downloadState.set('error'),
    });
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';

    if (!file.name.endsWith('.sql')) {
      alert($localize`:@@admin.backup.invalidFile:Only .sql files are accepted.`);
      return;
    }

    this.pendingFile = file;
    this.showConfirmModal = true;
  }

  cancelRestore() {
    this.pendingFile = null;
    this.showConfirmModal = false;
  }

  confirmRestore() {
    if (!this.pendingFile) return;
    this.showConfirmModal = false;
    this.restoreState.set('loading');

    const token = this.authService.authToken();
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
    const formData = new FormData();
    formData.append('file', this.pendingFile);
    this.pendingFile = null;

    this.http.post(`${environment.apiUrl}/admin/backup/restore`, formData, { headers }).subscribe({
      next: () => {
        this.restoreState.set('success');
        setTimeout(() => this.restoreState.set('idle'), 4000);
      },
      error: () => {
        this.restoreState.set('error');
        setTimeout(() => this.restoreState.set('idle'), 4000);
      },
    });
  }
}

