import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatrixColumn, MatrixRole, MatrixRow } from '../permission-matrix/permission-matrix-state';

/**
 * One permission table: rows against role columns. With `subColumns`, each role spans its
 * sub-columns (All / Own). Display only: ticking a box emits its key.
 */
@Component({
  selector: 'app-permission-table',
  templateUrl: './permission-table.component.html',
  styleUrl: './permission-table.component.css',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PermissionTableComponent {
  readonly roles = input.required<MatrixRole[]>();
  readonly rows = input.required<MatrixRow[]>();
  readonly firstHeading = input.required<string>();
  /** Sub-column headings repeated under each role; empty for one column per role. */
  readonly subColumns = input<MatrixColumn[]>([]);
  readonly subColumnsPerRole = input(1);
  readonly toggle = output<string>();
  /** Emits the key of a ticked box whose missing endpoint permissions should be ticked. */
  readonly fix = output<string>();
  readonly missingTitle = $localize`:@@permissions.missingEndpoints:This will not work: the role lacks these endpoint permissions:`;
  readonly autoTitle = $localize`:@@permissions.autoTicked:Ticked automatically: a permission you gave needs it`;
}
