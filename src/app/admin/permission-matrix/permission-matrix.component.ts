import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PermissionService } from '../../services/permission.service';
import { EntityScope, PermissionMatrixResponse, PermissionType } from '../../models/Permission';
import { SaveButtonComponent } from '../save-button/save-button.component';
import { PermissionTableComponent } from '../permission-table/permission-table.component';
import { UnsavedChangesModalComponent } from '../../components/unsaved-changes-modal/unsaved-changes-modal.component';
import { ConfirmsLeave, LeaveConfirmation } from '../../guards/unsaved-changes.guard';
import {
  DependencySource, MatrixRole, dependentsOfEndpoint, endpointChangeCount, entityColumns, entityRows, initialEntityChecks, initialRoleChecks,
  MatrixRow, missingEndpointPaths, parseEntityKey, parseRoleKey, roleKey, roleMatrixRows, rolesOf, snapshot, subforumRows, toSave, toggled,
} from './permission-matrix-state';

/** Where a dependency note is shown, and its text. */
export interface DependencyNotice {
  section: 'subforums' | 'entities' | 'advanced';
  warning: boolean;
  text: string;
}

@Component({
  selector: 'app-permission-matrix',
  host: { class: 'pun-page' },
  imports: [SaveButtonComponent, PermissionTableComponent, UnsavedChangesModalComponent],
  templateUrl: './permission-matrix.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './permission-matrix.component.css'
})
export class PermissionMatrixComponent implements OnInit, ConfirmsLeave {
  private permissionService = inject(PermissionService);
  private destroyRef = inject(DestroyRef);

  readonly data = signal<PermissionMatrixResponse | null>(null);
  readonly loadFailed = signal(false);
  readonly roleChecks = signal<ReadonlySet<string>>(new Set());
  readonly entityChecks = signal<ReadonlySet<string>>(new Set());
  private readonly baseline = signal('');
  private readonly baselineRoleChecks = signal<ReadonlySet<string>>(new Set());
  /** Endpoint permissions the page ticked because a permission needed them, until saved. */
  readonly autoEndpoints = signal<ReadonlySet<string>>(new Set());
  readonly notice = signal<DependencyNotice | null>(null);
  readonly advancedOpen = signal(false);
  readonly selectedSubforumId = signal<number | null>(null);
  readonly selectedEntityType = signal<string | null>(null);
  readonly saveState = signal<'idle' | 'loading' | 'success' | 'error'>('idle');

  readonly roles = computed(() => {
    const data = this.data();
    return data ? rolesOf(data) : [];
  });
  readonly subforums = computed(() => this.data()?.matrices[PermissionType.Subforum]?.subforums ?? []);
  readonly entityTypes = computed(() => this.data()?.entities.types ?? []);

  readonly subforumRows = computed(() =>
    this.withWarnings(subforumRows(this.data()?.matrices[PermissionType.Subforum], this.selectedSubforumId(), this.roles(), this.roleChecks(),
      this.data()?.dependencies)));
  readonly entityRows = computed(() =>
    this.withWarnings(entityRows(this.entityTypes().find(t => t.type === this.selectedEntityType()), this.roles(), this.entityChecks(),
      this.data()?.dependencies, this.roleChecks())));
  readonly entityColumns = computed(() => entityColumns(this.roles(),
    $localize`:@@permissions.scopeAll:All`, $localize`:@@permissions.scopeOwn:Own`));
  readonly frontendRows = computed(() => this.roleRows(PermissionType.Frontend));
  readonly backendRows = computed(() => this.roleRows(PermissionType.Backend));
  readonly endpointRows = computed(() =>
    roleMatrixRows(PermissionType.Endpoint, this.data()?.matrices[PermissionType.Endpoint], this.roles(), this.roleChecks(), this.autoEndpoints()));

  readonly endpointChanges = computed(() => endpointChangeCount(this.roleChecks(), this.baselineRoleChecks()));
  /** The collapsed Advanced header says how many endpoint permissions changed. */
  readonly showEndpointChanges = computed(() => !this.advancedOpen() && this.endpointChanges() > 0);
  readonly subforumNotice = computed(() => this.noticeIn('subforums'));
  readonly entityNotice = computed(() => this.noticeIn('entities'));
  readonly advancedNotice = computed(() => this.noticeIn('advanced'));

  readonly hasUnsavedChanges = computed(() =>
    this.data() !== null && snapshot(this.roleChecks(), this.entityChecks()) !== this.baseline());
  readonly leave = new LeaveConfirmation(() => this.hasUnsavedChanges());

  ngOnInit() {
    this.permissionService.getPermissionMatrix().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => this.load(data),
      error: () => this.loadFailed.set(true),
    });
  }

  confirmLeave(): Promise<boolean> {
    return this.leave.confirm();
  }

  selectSubforum(id: string) {
    this.selectedSubforumId.set(+id);
  }

  selectEntityType(type: string) {
    this.selectedEntityType.set(type);
  }

  /** Ticks the endpoints the subforum permission or entity grant with this key lacks. */
  fixMissingEndpoints(key: string) {
    this.notice.set(null);
    const grant = this.entityChecks().has(key) ? parseEntityKey(key) : null;
    if (grant) {
      const role = this.roles().find(r => r.id === grant.role_id);
      if (!role) return;
      this.roleChecks.set(this.tickNeededEndpoints(this.roleChecks(), {
        kind: 'entity', entityType: grant.entity_type, action: grant.action, scope: grant.scope,
      }, role, 'entities'));
      return;
    }
    const parsed = parseRoleKey(key, this.roles());
    if (parsed?.type !== PermissionType.Subforum) return;
    const separator = parsed.permission.lastIndexOf(':');
    this.roleChecks.set(this.tickNeededEndpoints(this.roleChecks(), {
      kind: 'subforum', permission: parsed.permission.slice(0, separator), subforumId: +parsed.permission.slice(separator + 1),
    }, parsed.role, 'subforums'));
  }

  onAdvancedToggle(event: Event) {
    this.advancedOpen.set((event.target as HTMLDetailsElement).open);
  }

  toggleRolePermission(key: string) {
    const parsed = parseRoleKey(key, this.roles());
    const ticking = !this.roleChecks().has(key);
    let next: ReadonlySet<string> = toggled(this.roleChecks(), key);
    this.notice.set(null);
    if (parsed?.type === PermissionType.Subforum && ticking) {
      const separator = parsed.permission.lastIndexOf(':');
      next = this.tickNeededEndpoints(next, {
        kind: 'subforum', permission: parsed.permission.slice(0, separator), subforumId: +parsed.permission.slice(separator + 1),
      }, parsed.role, 'subforums');
    }
    if (parsed?.type === PermissionType.Endpoint) {
      // A box the admin clicks is theirs, not the page's.
      this.autoEndpoints.update(set => new Set([...set].filter(k => k !== key)));
      if (!ticking) this.warnIfStillNeeded(parsed.permission, parsed.role, next);
    }
    this.roleChecks.set(next);
  }

  toggleEntityGrant(key: string) {
    const ticking = !this.entityChecks().has(key);
    this.entityChecks.update(set => toggled(set, key));
    this.notice.set(null);
    const grant = parseEntityKey(key);
    const role = this.roles().find(r => r.id === grant.role_id);
    if (ticking && role) {
      this.roleChecks.set(this.tickNeededEndpoints(this.roleChecks(), {
        kind: 'entity', entityType: grant.entity_type, action: grant.action, scope: grant.scope,
      }, role, 'entities'));
    }
  }

  saveMatrix() {
    const roleChecks = this.roleChecks();
    const entityChecks = this.entityChecks();
    this.saveState.set('loading');
    this.permissionService.savePermissionMatrix(toSave(roleChecks, entityChecks)).subscribe({
      next: () => {
        this.baseline.set(snapshot(roleChecks, entityChecks));
        this.baselineRoleChecks.set(roleChecks);
        this.autoEndpoints.set(new Set());
        this.notice.set(null);
        this.flashState('success');
      },
      error: () => this.flashState('error'),
    });
  }

  private load(data: PermissionMatrixResponse) {
    const roles = rolesOf(data);
    const roleChecks = initialRoleChecks(data, roles);
    const entityChecks = initialEntityChecks(data);
    this.data.set(data);
    this.roleChecks.set(roleChecks);
    this.entityChecks.set(entityChecks);
    this.baseline.set(snapshot(roleChecks, entityChecks));
    this.baselineRoleChecks.set(roleChecks);
    this.selectedSubforumId.set(data.matrices[PermissionType.Subforum]?.subforums?.[0]?.id ?? null);
    this.selectedEntityType.set(data.entities.types[0]?.type ?? null);
  }

  private roleRows(type: PermissionType) {
    return roleMatrixRows(type, this.data()?.matrices[type], this.roles(), this.roleChecks());
  }

  /** Adds the endpoint permissions source needs for role and says so in section. */
  private tickNeededEndpoints(checks: ReadonlySet<string>, source: DependencySource, role: MatrixRole,
    section: DependencyNotice['section']): ReadonlySet<string> {
    const data = this.data();
    if (!data) return checks;
    const missing = missingEndpointPaths(data.dependencies, source, role, checks);
    if (missing.length === 0) return checks;
    const keys = missing.map(path => roleKey(PermissionType.Endpoint, role.name, path));
    const next = new Set(checks);
    keys.forEach(key => next.add(key));
    this.autoEndpoints.update(set => new Set([...set, ...keys]));
    const endpoints = missing.map(path => this.endpointLabel(path)).join(', ');
    this.notice.set({
      section, warning: false,
      text: $localize`:@@permissions.endpointsAdded:Also allowed for ${role.name} the endpoints that ${this.sourceLabel(source)} needs: ${endpoints}`,
    });
    return next;
  }

  /** Warns when the unticked endpoint path is still needed by a permission role holds. */
  private warnIfStillNeeded(path: string, role: MatrixRole, roleChecks: ReadonlySet<string>) {
    const data = this.data();
    if (!data) return;
    const dependents = dependentsOfEndpoint(data.dependencies, path, role, roleChecks, this.entityChecks(), this.roles());
    if (dependents.length === 0) return;
    const permissions = dependents.map(source => this.sourceLabel(source)).join('; ');
    this.notice.set({
      section: 'advanced', warning: true,
      text: $localize`:@@permissions.endpointStillNeeded:${role.name} still needs this endpoint for: ${permissions}. Those permissions will not work without it.`,
    });
  }

  /** Labels the endpoints that ticked boxes lack, for their warning popovers. */
  private withWarnings(rows: MatrixRow[]): MatrixRow[] {
    return rows.map(row => ({
      ...row,
      cells: row.cells.map(c => c?.missing?.length ? { ...c, missingLabels: c.missing.map(path => this.endpointLabel(path)) } : c),
    }));
  }

  private endpointLabel(path: string): string {
    const label = this.data()?.matrices[PermissionType.Endpoint]?.permissions[path];
    return label ? `${label} (${path})` : path;
  }

  private sourceLabel(source: DependencySource): string {
    if (source.kind === 'subforum') {
      const label = this.data()?.matrices[PermissionType.Subforum]?.permissions[source.permission] ?? source.permission;
      const subforum = this.subforums().find(s => s.id === source.subforumId)?.name ?? source.subforumId;
      return `${label} (${subforum})`;
    }
    const type = this.entityTypes().find(t => t.type === source.entityType);
    const action = type?.actions.find(a => a.action === source.action)?.label ?? source.action;
    return `${type?.label ?? source.entityType}: ${action}, ${this.scopeLabel(source.scope)}`;
  }

  private scopeLabel(scope: EntityScope): string {
    return scope === 'own' ? $localize`:@@permissions.scopeOwn:Own` : $localize`:@@permissions.scopeAll:All`;
  }

  private noticeIn(section: DependencyNotice['section']): DependencyNotice | null {
    const notice = this.notice();
    return notice?.section === section ? notice : null;
  }

  private flashState(state: 'success' | 'error') {
    this.saveState.set(state);
    setTimeout(() => this.saveState.set('idle'), 3000);
  }
}
