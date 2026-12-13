import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { Chart } from 'chart.js';
import { DiskUsage, DiskUsageComponent, formatBytes, legendRows } from './disk-usage.component';
import { ApiService } from '../../../services/api.service';

const GB = 1024 ** 3;
const MEASURED: DiskUsage = {
  measured_at: 'Today 10:15 AM',
  total: 100 * GB,
  slices: [
    { key: 'database', bytes: 5 * GB },
    { key: 'files', bytes: 15 * GB },
    { key: 'other', bytes: 30 * GB },
    { key: 'free', bytes: 50 * GB },
  ],
};

describe('DiskUsageComponent', () => {
  let fixture: ComponentFixture<DiskUsageComponent>;

  function setup(response: () => Observable<DiskUsage>) {
    const api: Partial<ApiService> = {
      get: (<T>(): Observable<T> => response() as Observable<T>) as ApiService['get'],
    };
    TestBed.configureTestingModule({
      imports: [DiskUsageComponent],
      providers: [{ provide: ApiService, useValue: api }],
    });
    fixture = TestBed.createComponent(DiskUsageComponent);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const rowsText = () => Array.from(el().querySelectorAll('tbody tr')).map(r =>
    Array.from(r.querySelectorAll('td')).map(td => td.textContent?.trim()));

  it('draws the pie and lists every slice with its size and share', () => {
    setup(() => of(structuredClone(MEASURED)));
    expect(el().textContent).toContain('Total: 100.0 GB');
    expect(el().textContent).toContain('Measured Today 10:15 AM');
    expect(rowsText()).toEqual([
      ['Database', '5.0 GB', '5.0%'],
      ['Uploaded files', '15.0 GB', '15.0%'],
      ['System and other', '30.0 GB', '30.0%'],
      ['Free', '50.0 GB', '50.0%'],
    ]);
    const canvas = el().querySelector('canvas')!;
    const chart = Chart.getChart(canvas)!;
    expect(chart).toBeTruthy();
    expect(chart.data.datasets[0].data).toEqual([5 * GB, 15 * GB, 30 * GB, 50 * GB]);
  });

  it('explains that the first measurement is not ready', () => {
    setup(() => of({ measured_at: null, total: 0, slices: [] }));
    expect(el().textContent).toContain('the first measurement is not ready yet');
    expect(el().querySelector('canvas')).toBeNull();
    expect(rowsText()).toEqual([]);
  });

  it('shows the not-ready text when loading fails', () => {
    spyOn(console, 'error');
    setup(() => throwError(() => new Error('500')));
    expect(el().textContent).toContain('the first measurement is not ready yet');
    expect(el().querySelector('canvas')).toBeNull();
  });
});

describe('formatBytes', () => {
  const cases: [number, string][] = [
    [0, '0 B'],
    [512, '512 B'],
    [1536, '1.5 KB'],
    [5 * 1024 ** 2, '5.0 MB'],
    [2.25 * GB, '2.3 GB'],
    [3 * 1024 ** 4, '3.0 TB'],
    [2048 * 1024 ** 4, '2048.0 TB'],
  ];
  for (const [bytes, text] of cases) {
    it(`${bytes} → ${text}`, () => expect(formatBytes(bytes)).toBe(text));
  }
});

describe('legendRows', () => {
  it('keeps colours tied to the owner and labels unknown keys by their key', () => {
    const rows = legendRows({ measured_at: 'now', total: 0, slices: [{ key: 'logs', bytes: 10 }, { key: 'mystery', bytes: 5 }] });
    expect(rows.map(r => [r.label, r.color, r.percent])).toEqual([
      ['Logs', '#008a17', ''],
      ['mystery', '#8c8c8c', ''],
    ]);
  });
});
