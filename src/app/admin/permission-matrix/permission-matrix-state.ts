import {
  EntityScope, EntityTypeView, PermissionDependencies, PermissionMatrixObject, PermissionMatrixResponse, PermissionMatrixSave,
  PermissionType, RoleEntityGrant,
} from '../../models/Permission';

export interface MatrixRole {
  id: number;
  name: string;
}

/** One checkbox: its key in the checked set, whether it is ticked, and whether the page ticked it. */
export interface MatrixCell {
  key: string;
  checked: boolean;
  auto?: boolean;
  /** For a ticked box: the endpoint paths it needs that its role lacks. */
  missing?: string[];
  /** Labels of the missing endpoints, for the warning popover. */
  missingLabels?: string[];
}

/** One table row; a null cell is a combination that cannot be granted. */
export interface MatrixRow {
  key: string;
  label: string;
  cells: (MatrixCell | null)[];
}

/** A table column heading. */
export interface MatrixColumn {
  label: string;
}

export const ENTITY_SCOPES: EntityScope[] = ['all', 'own'];

/** The roles of the response, by id. */
export function rolesOf(res: PermissionMatrixResponse): MatrixRole[] {
  const first = Object.values(res.matrices)[0];
  if (!first) return [];
  return Object.entries(first.roles)
    .map(([id, name]) => ({ id: +id, name }))
    .sort((a, b) => a.id - b.id);
}

/** Key of a role permission in the save format: "<type>.<role name>.<permission>". */
export function roleKey(type: PermissionType, roleName: string, permission: string): string {
  return `${type}.${roleName}.${permission}`;
}

/** Key of a role entity grant: "<role id>|<entity type>|<action>|<scope>". */
export function entityKey(g: RoleEntityGrant): string {
  return `${g.role_id}|${g.entity_type}|${g.action}|${g.scope}`;
}

export function parseEntityKey(key: string): RoleEntityGrant {
  const [roleId, entityType, action, scope] = key.split('|');
  return { role_id: +roleId, entity_type: entityType, action, scope: scope as EntityScope };
}

/** Every ticked role permission of the response. */
export function initialRoleChecks(res: PermissionMatrixResponse, roles: MatrixRole[]): Set<string> {
  const checked = new Set<string>();
  for (const [type, matrix] of Object.entries(res.matrices)) {
    for (const [permission, byRole] of Object.entries(matrix.matrix)) {
      for (const role of roles) {
        if (byRole[role.id]) checked.add(roleKey(+type, role.name, permission));
      }
    }
  }
  return checked;
}

/** Every role entity grant of the response. */
export function initialEntityChecks(res: PermissionMatrixResponse): Set<string> {
  return new Set(res.entities.grants.map(entityKey));
}

/** A role permission key split into its parts. */
export interface ParsedRoleKey {
  type: PermissionType;
  role: MatrixRole;
  permission: string;
}

/** Splits a role permission key; role names may contain dots, so they are matched, not split. */
export function parseRoleKey(key: string, roles: MatrixRole[]): ParsedRoleKey | null {
  const dot = key.indexOf('.');
  const type = +key.slice(0, dot) as PermissionType;
  const rest = key.slice(dot + 1);
  const role = roles.find(r => rest.startsWith(`${r.name}.`));
  return role ? { type, role, permission: rest.slice(role.name.length + 1) } : null;
}

/** Rows of a plain role matrix (endpoint, frontend, backend permissions); keys in `auto` are marked. */
export function roleMatrixRows(type: PermissionType, matrix: PermissionMatrixObject | undefined, roles: MatrixRole[], checked: ReadonlySet<string>,
  auto: ReadonlySet<string> = new Set()): MatrixRow[] {
  if (!matrix) return [];
  return matrix.permission_order.map(permission => ({
    key: permission,
    label: matrix.permissions[permission] ?? permission,
    cells: roles.map(role => {
      const key = roleKey(type, role.name, permission);
      return { ...cell(key, checked), auto: auto.has(key) };
    }),
  }));
}

/** Rows of the subforum matrix for one subforum; with deps, ticked boxes list the endpoints their role lacks. */
export function subforumRows(matrix: PermissionMatrixObject | undefined, subforumId: number | null, roles: MatrixRole[], checked: ReadonlySet<string>,
  deps?: PermissionDependencies): MatrixRow[] {
  if (!matrix || subforumId === null) return [];
  return matrix.permission_order.map(permission => ({
    key: permission,
    label: matrix.permissions[permission] ?? permission,
    cells: roles.map(role => {
      const c = cell(roleKey(PermissionType.Subforum, role.name, `${permission}:${subforumId}`), checked);
      return c.checked && deps
        ? { ...c, missing: missingEndpointPaths(deps, { kind: 'subforum', permission, subforumId }, role, checked) }
        : c;
    }),
  }));
}

/** Columns of an entity table: All and Own for each role. */
export function entityColumns(roles: MatrixRole[], allLabel: string, ownLabel: string): MatrixColumn[] {
  return roles.flatMap(() => [{ label: allLabel }, { label: ownLabel }]);
}

/**
 * Rows of one entity type: each action against each role's All and Own. With deps, ticked boxes
 * list the endpoints their role lacks in roleChecks.
 */
export function entityRows(view: EntityTypeView | undefined, roles: MatrixRole[], checked: ReadonlySet<string>,
  deps?: PermissionDependencies, roleChecks: ReadonlySet<string> = new Set()): MatrixRow[] {
  if (!view) return [];
  return view.actions.map(a => ({
    key: a.action,
    label: a.label,
    cells: roles.flatMap(role => ENTITY_SCOPES.map(scope => {
      if (!a.scopes.includes(scope)) return null;
      const c = cell(entityKey({ role_id: role.id, entity_type: view.type, action: a.action, scope }), checked);
      return c.checked && deps
        ? { ...c, missing: missingEndpointPaths(deps, { kind: 'entity', entityType: view.type, action: a.action, scope }, role, roleChecks) }
        : c;
    })),
  }));
}

function cell(key: string, checked: ReadonlySet<string>): MatrixCell {
  return { key, checked: checked.has(key) };
}

/** A copy of set with key added or removed. */
export function toggled(set: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(set);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/** The request body saving both checked sets. */
export function toSave(roleChecks: ReadonlySet<string>, entityChecks: ReadonlySet<string>): PermissionMatrixSave {
  return { permissions: [...roleChecks], entity_permissions: [...entityChecks].map(parseEntityKey) };
}

/** A stable string of both sets, to compare the page against what was loaded or saved. */
export function snapshot(roleChecks: ReadonlySet<string>, entityChecks: ReadonlySet<string>): string {
  return JSON.stringify([[...roleChecks].sort(), [...entityChecks].sort()]);
}

/** A permission whose endpoint permissions the page ticks along with it. */
export type DependencySource =
  | { kind: 'subforum'; permission: string; subforumId: number }
  | { kind: 'entity'; entityType: string; action: string; scope: EntityScope };

/** The endpoint paths source needs. */
export function endpointsNeededBy(deps: PermissionDependencies, source: DependencySource): string[] {
  return source.kind === 'subforum'
    ? deps.subforum[source.permission] ?? []
    : deps.entity[source.entityType]?.[source.action] ?? [];
}

/** The endpoint paths that source needs and role lacks in checks. */
export function missingEndpointPaths(deps: PermissionDependencies, source: DependencySource, role: MatrixRole, checks: ReadonlySet<string>): string[] {
  return endpointsNeededBy(deps, source).filter(path => !checks.has(roleKey(PermissionType.Endpoint, role.name, path)));
}

/** The ticked permissions of role that need the endpoint at path. */
export function dependentsOfEndpoint(deps: PermissionDependencies, path: string, role: MatrixRole,
  roleChecks: ReadonlySet<string>, entityChecks: ReadonlySet<string>, roles: MatrixRole[]): DependencySource[] {
  const sources: DependencySource[] = [];
  for (const key of roleChecks) {
    const parsed = parseRoleKey(key, roles);
    if (!parsed || parsed.type !== PermissionType.Subforum || parsed.role.id !== role.id) continue;
    const separator = parsed.permission.lastIndexOf(':');
    const source: DependencySource = {
      kind: 'subforum', permission: parsed.permission.slice(0, separator), subforumId: +parsed.permission.slice(separator + 1),
    };
    if (endpointsNeededBy(deps, source).includes(path)) sources.push(source);
  }
  for (const key of entityChecks) {
    const grant = parseEntityKey(key);
    if (grant.role_id !== role.id) continue;
    const source: DependencySource = { kind: 'entity', entityType: grant.entity_type, action: grant.action, scope: grant.scope };
    if (endpointsNeededBy(deps, source).includes(path)) sources.push(source);
  }
  return sources;
}

/** How many endpoint permissions differ between the two sets. */
export function endpointChangeCount(current: ReadonlySet<string>, baseline: ReadonlySet<string>): number {
  const prefix = `${PermissionType.Endpoint}.`;
  let count = 0;
  for (const key of current) if (key.startsWith(prefix) && !baseline.has(key)) count++;
  for (const key of baseline) if (key.startsWith(prefix) && !current.has(key)) count++;
  return count;
}
