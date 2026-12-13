import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { ArcElement, Chart, PieController, Tooltip } from 'chart.js';
import { ApiService } from '../../../services/api.service';

Chart.register(PieController, ArcElement, Tooltip);

export interface DiskSlice {
  key: string;
  bytes: number;
}

export interface DiskUsage {
  measured_at: string | null;
  total: number;
  slices: DiskSlice[];
}

export interface DiskLegendRow {
  key: string;
  label: string;
  size: string;
  percent: string;
  color: string;
}

// Each owner keeps its colour whatever else is on the disk; free and other are neutral greys.
// The slices come as database, files, logs, search, backups: neighbours checked for colour-blind
// separation.
const SLICE_COLORS: Record<string, string> = {
  database: '#257de0',
  files: '#ee7fac',
  logs: '#008a17',
  search: '#6a4ce2',
  backups: '#ec4647',
  other: '#8c8c8c',
  free: '#d9d9d9',
};

const SLICE_LABELS: Record<string, string> = {
  database: $localize`:@@admin.disk.database:Database`,
  files: $localize`:@@admin.disk.files:Uploaded files`,
  search: $localize`:@@admin.disk.search:Search indexes`,
  backups: $localize`:@@admin.disk.backups:Backups`,
  logs: $localize`:@@admin.disk.logs:Logs`,
  other: $localize`:@@admin.disk.other:System and other`,
  free: $localize`:@@admin.disk.free:Free`,
};

const UNITS = [
  $localize`:@@admin.disk.unitB:B`,
  $localize`:@@admin.disk.unitKB:KB`,
  $localize`:@@admin.disk.unitMB:MB`,
  $localize`:@@admin.disk.unitGB:GB`,
  $localize`:@@admin.disk.unitTB:TB`,
];

export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${unit === 0 ? value : value.toFixed(1)} ${UNITS[unit]}`;
}

export function legendRows(usage: DiskUsage): DiskLegendRow[] {
  return usage.slices.map(s => ({
    key: s.key,
    label: SLICE_LABELS[s.key] ?? s.key,
    size: formatBytes(s.bytes),
    percent: usage.total > 0 ? `${(s.bytes / usage.total * 100).toFixed(1)}%` : '',
    color: SLICE_COLORS[s.key] ?? SLICE_COLORS['other'],
  }));
}

@Component({
  selector: 'app-disk-usage',
  standalone: true,
  imports: [],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './disk-usage.component.html',
  styles: [`
    .disk-usage canvas { max-width: 260px; max-height: 260px; }
    .disk-usage-legend td { padding: 2px 8px 2px 0; }
    .disk-usage-legend td + td { text-align: right; }
    .disk-usage-swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; }
  `],
})
export class DiskUsageComponent implements OnInit, OnDestroy {
  private apiService = inject(ApiService);

  usage = signal<DiskUsage | null>(null);
  rows = computed(() => {
    const usage = this.usage();
    return usage ? legendRows(usage) : [];
  });
  measured = computed(() => this.usage()?.measured_at ?? null);
  totalSize = computed(() => formatBytes(this.usage()?.total ?? 0));

  private canvas = viewChild<ElementRef<HTMLCanvasElement>>('pieCanvas');
  private chart: Chart | null = null;

  constructor() {
    effect(() => this.draw(this.rows(), this.usage(), this.canvas()));
  }

  ngOnInit() {
    this.apiService.get<DiskUsage>('admin/disk-usage').subscribe({
      next: data => this.usage.set(data),
      error: err => console.error('Failed to load disk usage', err),
    });
  }

  ngOnDestroy() {
    this.chart?.destroy();
  }

  private draw(rows: DiskLegendRow[], usage: DiskUsage | null, canvas: ElementRef<HTMLCanvasElement> | undefined) {
    this.chart?.destroy();
    this.chart = null;
    if (!usage || !canvas || rows.length === 0) return;
    this.chart = new Chart(canvas.nativeElement, {
      type: 'pie',
      data: {
        labels: rows.map(r => r.label),
        datasets: [{
          data: usage.slices.map(s => s.bytes),
          backgroundColor: rows.map(r => r.color),
          borderColor: '#ffffff',
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: ctx => `${rows[ctx.dataIndex].size} (${rows[ctx.dataIndex].percent})` } },
        },
      },
    });
  }
}
