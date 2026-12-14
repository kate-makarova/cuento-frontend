export interface PermissionMatrixObject {
  roles:       { [key: number]: string };
  permissions: { [key: string]: string };
  matrix:      {[key: string]: {[key: number]: boolean}};
  permission_order: string[];
  /** Only on the subforum matrix: permissions/permission_order hold bare keys, matrix per-subforum ones. */
  subforums?: { id: number; name: string }[];
}

/** Role matrix keys, as the backend's PermissionType. */
export enum PermissionType {
  Endpoint = 0,
  Subforum = 1,
  Frontend = 2,
  Backend = 3,
}

export type EntityScope = 'all' | 'own';

export interface EntityActionView {
  action: string;
  label: string;
  scopes: EntityScope[];
}

export interface EntityTypeView {
  type: string;
  label: string;
  actions: EntityActionView[];
}

export interface RoleEntityGrant {
  role_id: number;
  entity_type: string;
  action: string;
  scope: EntityScope;
}

export interface PermissionMatrixResponse {
  matrices: { [type: number]: PermissionMatrixObject };
  entities: { types: EntityTypeView[]; grants: RoleEntityGrant[] };
  dependencies: PermissionDependencies;
}

/** Endpoint paths each subforum permission (bare key) and entity action needs to be usable. */
export interface PermissionDependencies {
  subforum: { [permission: string]: string[] };
  entity: { [entityType: string]: { [action: string]: string[] } };
}

export interface PermissionMatrixSave {
  permissions: string[];
  entity_permissions: RoleEntityGrant[];
}

export type EntitySubjectType = 'user' | 'character' | 'faction' | 'role';

/** A one-off grant on one entity, as the access panel lists it. */
export interface EntityGrant {
  id: number;
  subject_type: EntitySubjectType;
  subject_id: number;
  subject_name: string;
  action: string;
}

export interface EntityAccess {
  grants: EntityGrant[];
  actions: { action: string; label: string }[];
  roles: { id: number; name: string }[];
}

/** What the viewer may do with a chronology, playlist, map or faction. */
export interface EntityAccessFlags {
  can_edit: boolean;
  can_delete: boolean;
  can_manage_access: boolean;
}
