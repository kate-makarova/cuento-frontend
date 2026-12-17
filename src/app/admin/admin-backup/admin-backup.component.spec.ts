import { ComponentFixture, TestBed, fakeAsync, tick, discardPeriodicTasks } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { AdminBackupComponent, FILES_ARCHIVE_POLL_MS, FilesArchiveStatus } from './admin-backup.component';
import { ApiService } from '../../services/api.service';

const NONE: FilesArchiveStatus = { exists: false, running: false, size_bytes: 0, stale: false };
const RUNNING: FilesArchiveStatus = { exists: false, running: true, size_bytes: 0, stale: false };
const FRESH: FilesArchiveStatus = {
  exists: true, running: false, size_bytes: 1536, stale: false,
  created_at: 'today at 10:00', file_name: 'files_2026-12-17_10-00-00.tar.gz',
};
const STALE: FilesArchiveStatus = { ...FRESH, stale: true, created_at: '12/10/2026' };

describe('AdminBackupComponent files archive', () => {
  let fixture: ComponentFixture<AdminBackupComponent>;
  let statuses: (FilesArchiveStatus | 'fail')[];
  let statusGets: number;
  let posts: string[];
  let postResult: () => Observable<unknown>;
  let blobResult: () => Observable<Blob>;
  let saved: string[];

  function setup(...sequence: (FilesArchiveStatus | 'fail')[]) {
    statuses = sequence;
    statusGets = 0;
    posts = [];
    saved = [];
    postResult = () => of({});
    blobResult = () => of(new Blob(['archive']));
    const api: Partial<ApiService> = {
      get: (<T>(endpoint: string): Observable<T> => {
        if (endpoint !== 'admin/backup/files') return throwError(() => new Error('not under test'));
        const status = statuses[Math.min(statusGets++, statuses.length - 1)];
        if (status === 'fail') return throwError(() => new Error('502'));
        return of(structuredClone(status) as T);
      }) as ApiService['get'],
      post: (<T>(endpoint: string): Observable<T> => {
        posts.push(endpoint);
        return postResult() as Observable<T>;
      }) as ApiService['post'],
      getBlob: () => blobResult(),
    };
    spyOn(URL, 'createObjectURL').and.returnValue('blob:archive');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
    TestBed.configureTestingModule({
      imports: [AdminBackupComponent],
      providers: [{ provide: ApiService, useValue: api }],
    });
    fixture = TestBed.createComponent(AdminBackupComponent);
    fixture.detectChanges();
  }

  function section(): HTMLElement {
    const el = (fixture.nativeElement as HTMLElement).querySelector('.files-archive');
    if (!el) throw new Error('no files archive section');
    return el as HTMLElement;
  }

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(section().querySelectorAll('button')).find(b => b.textContent?.trim() === label);
  }

  function click(label: string) {
    const b = button(label);
    if (!b) throw new Error(`no ${label} button`);
    b.click();
    fixture.detectChanges();
  }

  it('offers to generate when there is no archive yet', () => {
    setup(NONE);
    expect(section().textContent).toContain('No archive has been generated yet.');
    expect(button('Generate archive')).toBeTruthy();
    expect(button('Download archive')).toBeUndefined();
    expect(section().querySelector('.files-archive-stale')).toBeNull();
  });

  it('shows the date and size of a fresh archive without the stale warning', () => {
    setup(FRESH);
    expect(section().textContent).toContain('Generated today at 10:00, 1.5 KB');
    expect(button('Regenerate')).toBeTruthy();
    expect(button('Download archive')?.disabled).toBeFalse();
    expect(section().querySelector('.files-archive-stale')).toBeNull();
  });

  it('suggests regenerating an archive older than 24 hours, and still allows downloading it', () => {
    setup(STALE);
    expect(section().querySelector('.files-archive-stale')?.textContent).toContain('Regenerate it before downloading.');
    expect(button('Download archive')?.disabled).toBeFalse();
  });

  it('generates, polls while running, then offers the download', fakeAsync(() => {
    setup(NONE, RUNNING, RUNNING, FRESH);
    click('Generate archive');

    expect(posts).toEqual(['admin/backup/files']);
    expect(section().textContent).toContain('Generating the archive…');
    expect(button('Generate archive')?.disabled).toBeTrue();

    tick(FILES_ARCHIVE_POLL_MS);
    fixture.detectChanges();
    expect(section().textContent).toContain('Generating the archive…');

    tick(FILES_ARCHIVE_POLL_MS);
    fixture.detectChanges();
    expect(section().textContent).not.toContain('Generating the archive…');
    expect(button('Download archive')).toBeTruthy();

    // Polling stops once the archive is done.
    const gets = statusGets;
    tick(FILES_ARCHIVE_POLL_MS * 3);
    expect(statusGets).toBe(gets);
    discardPeriodicTasks();
  }));

  it('keeps polling when a status reload fails during a run', fakeAsync(() => {
    setup(RUNNING, 'fail', FRESH);
    expect(section().textContent).toContain('Generating the archive…');

    tick(FILES_ARCHIVE_POLL_MS);
    fixture.detectChanges();
    expect(section().textContent).toContain('Generating the archive…');

    tick(FILES_ARCHIVE_POLL_MS);
    fixture.detectChanges();
    expect(button('Download archive')).toBeTruthy();
    discardPeriodicTasks();
  }));

  it('hides the stale warning while a new archive is generated', () => {
    setup({ ...STALE, running: true });
    expect(section().querySelector('.files-archive-stale')).toBeNull();
    expect(button('Regenerate')?.disabled).toBeTrue();
    expect(button('Download archive')?.disabled).toBeTrue();
  });

  it('saves the download under the name the server gives', () => {
    setup(FRESH);
    click('Download archive');
    expect(saved).toEqual(['files_2026-12-17_10-00-00.tar.gz']);
    expect(button('Download archive')?.disabled).toBeFalse();
  });

  it('reports a failed download', () => {
    setup(FRESH);
    blobResult = () => throwError(() => new Error('404'));
    click('Download archive');
    expect(saved).toEqual([]);
    expect(section().textContent).toContain('Failed to download the archive.');
  });

  it('shows why the last generation failed, alongside the archive that was kept', () => {
    setup({ ...FRESH, error: 'reading assets: permission denied' });
    expect(section().textContent).toContain('Generating the archive failed: reading assets: permission denied');
    expect(button('Download archive')).toBeTruthy();
  });

  it('reports a refused start and shows the current state', () => {
    setup(FRESH, RUNNING);
    postResult = () => throwError(() => new Error('409'));
    click('Regenerate');
    expect(section().textContent).toContain('Could not start generating the archive.');
    expect(section().textContent).toContain('Generating the archive…');
  });
});
