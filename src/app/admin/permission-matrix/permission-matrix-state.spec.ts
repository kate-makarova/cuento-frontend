import { PermissionMatrixResponse, PermissionType } from '../../models/Permission';
import {
  dependentsOfEndpoint, endpointChangeCount, entityRows, initialEntityChecks, initialRoleChecks, missingEndpointPaths, parseRoleKey,
  roleMatrixRows, rolesOf, snapshot, subforumRows, toSave, toggled,
} from './permission-matrix-state';

export function matrixResponse(): PermissionMatrixResponse {
  const roles = { 1: 'guest', 2: 'user', 3: 'admin' };
  return {
    matrices: {
      [PermissionType.Endpoint]: {
        roles, permission_order: ['/faction/create', '/topic/create', '/chronology/create'],
        permissions: { '/faction/create': 'Create a faction', '/topic/create': 'Create topic', '/chronology/create': 'Create a chronology' },
        matrix: {
          '/faction/create': { 1: false, 2: true, 3: true },
          '/topic/create': { 1: false, 2: false, 3: true },
          '/chronology/create': { 1: false, 2: true, 3: true },
        },
      },
      [PermissionType.Subforum]: {
        roles, permission_order: ['subforum_read', 'subforum_post', 'subforum_create_general_topic'],
        permissions: { subforum_read: 'View subforum', subforum_post: 'Post', subforum_create_general_topic: 'Create topics' },
        matrix: {
          'subforum_read:4': { 1: true, 2: true, 3: true }, 'subforum_post:4': { 1: false, 2: true, 3: true },
          'subforum_create_general_topic:4': { 1: false, 2: false, 3: true },
          'subforum_read:9': { 1: false, 2: false, 3: true }, 'subforum_post:9': { 1: false, 2: false, 3: true },
          'subforum_create_general_topic:9': { 1: false, 2: false, 3: true },
        },
        subforums: [{ id: 4, name: 'Game' }, { id: 9, name: 'Staff' }],
      },
      [PermissionType.Frontend]: {
        roles, permission_order: ['show_admin_page'], permissions: { show_admin_page: 'Show admin page' },
        matrix: { show_admin_page: { 1: false, 2: false, 3: true } },
      },
      [PermissionType.Backend]: {
        roles, permission_order: ['edit_others_user_data'], permissions: { edit_others_user_data: "Edit others' user data" },
        matrix: { edit_others_user_data: { 1: false, 2: false, 3: true } },
      },
    },
    entities: {
      types: [
        { type: 'chronology', label: 'Chronologies', actions: [
          { action: 'create', label: 'Create', scopes: ['all'] },
          { action: 'edit', label: 'Edit', scopes: ['all', 'own'] },
        ] },
        { type: 'faction', label: 'Factions', actions: [{ action: 'edit', label: 'Edit', scopes: ['all'] }] },
      ],
      grants: [
        { role_id: 2, entity_type: 'chronology', action: 'create', scope: 'all' },
        { role_id: 2, entity_type: 'chronology', action: 'edit', scope: 'own' },
        { role_id: 3, entity_type: 'chronology', action: 'edit', scope: 'all' },
      ],
    },
    dependencies: {
      subforum: { subforum_create_general_topic: ['/topic/create'] },
      entity: { chronology: { create: ['/chronology/create'] } },
    },
  };
}

describe('permission matrix state', () => {
  const res = matrixResponse();
  const roles = rolesOf(res);

  it('orders roles by id', () => {
    expect(roles.map(r => r.name)).toEqual(['guest', 'user', 'admin']);
  });

  it('keys ticked role permissions in the save format', () => {
    const checked = initialRoleChecks(res, roles);
    expect(checked.has('0.user./faction/create')).toBeTrue();
    expect(checked.has('0.guest./faction/create')).toBeFalse();
    expect(checked.has('1.guest.subforum_read:4')).toBeTrue();
    expect(checked.has('2.admin.show_admin_page')).toBeTrue();
  });

  it('builds the rows of one subforum only', () => {
    const rows = subforumRows(res.matrices[PermissionType.Subforum], 9, roles, initialRoleChecks(res, roles));
    expect(rows.map(r => r.label)).toEqual(['View subforum', 'Post', 'Create topics']);
    expect(rows[0].cells.map(c => c?.checked)).toEqual([false, false, true]);
    expect(rows[0].cells[2]!.key).toBe('1.admin.subforum_read:9');
  });

  it('has no subforum rows without a selected subforum', () => {
    expect(subforumRows(res.matrices[PermissionType.Subforum], null, roles, new Set())).toEqual([]);
  });

  it('builds plain matrix rows in permission order', () => {
    const rows = roleMatrixRows(PermissionType.Endpoint, res.matrices[PermissionType.Endpoint], roles, initialRoleChecks(res, roles));
    expect(rows[0].label).toBe('Create a faction');
    expect(rows[0].cells.map(c => c?.checked)).toEqual([false, true, true]);
  });

  it('gives each entity action an All and an Own cell per role, null where a scope does not apply', () => {
    const rows = entityRows(res.entities.types[0], roles, initialEntityChecks(res));
    const create = rows.find(r => r.key === 'create')!;
    const edit = rows.find(r => r.key === 'edit')!;
    expect(create.cells.length).toBe(6);
    expect(create.cells.filter(c => c === null).length).toBe(3); // no Own for create
    expect(edit.cells.map(c => c?.checked)).toEqual([false, false, false, true, true, false]);
    expect(edit.cells[3]!.key).toBe('2|chronology|edit|own');
  });

  it('toggles a key without touching the original set', () => {
    const set = new Set(['a']);
    expect([...toggled(set, 'b')].sort()).toEqual(['a', 'b']);
    expect([...toggled(set, 'a')]).toEqual([]);
    expect([...set]).toEqual(['a']);
  });

  it('turns both sets into the save request', () => {
    const save = toSave(new Set(['0.user./faction/create']), new Set(['2|playlist|create|all']));
    expect(save).toEqual({
      permissions: ['0.user./faction/create'],
      entity_permissions: [{ role_id: 2, entity_type: 'playlist', action: 'create', scope: 'all' }],
    });
  });

  it('snapshots ignore insertion order', () => {
    expect(snapshot(new Set(['a', 'b']), new Set(['x']))).toBe(snapshot(new Set(['b', 'a']), new Set(['x'])));
    expect(snapshot(new Set(['a']), new Set())).not.toBe(snapshot(new Set(['a']), new Set(['x'])));
  });

  it('splits role keys whose role name contains a dot', () => {
    const dotted = [...roles, { id: 5, name: 'game.master' }];
    expect(parseRoleKey('1.game.master.subforum_read:4', dotted)).toEqual({ type: PermissionType.Subforum, role: dotted[3], permission: 'subforum_read:4' });
    expect(parseRoleKey('1.nobody.subforum_read:4', roles)).toBeNull();
  });

  it('lists only the endpoints the role still lacks', () => {
    const checks = initialRoleChecks(res, roles);
    const topic = { kind: 'subforum' as const, permission: 'subforum_create_general_topic', subforumId: 4 };
    expect(missingEndpointPaths(res.dependencies, topic, roles[1], checks)).toEqual(['/topic/create']);
    expect(missingEndpointPaths(res.dependencies, topic, roles[2], checks)).toEqual([]); // admin has it
    expect(missingEndpointPaths(res.dependencies, { kind: 'subforum', permission: 'subforum_read', subforumId: 4 }, roles[1], checks)).toEqual([]);
  });

  it('finds the ticked permissions of one role that need an endpoint', () => {
    const roleChecks = new Set(['1.user.subforum_create_general_topic:9', '1.admin.subforum_create_general_topic:4', '1.user.subforum_read:4']);
    const entityChecks = new Set(['2|chronology|create|all', '3|chronology|create|all']);
    expect(dependentsOfEndpoint(res.dependencies, '/topic/create', roles[1], roleChecks, entityChecks, roles))
      .toEqual([{ kind: 'subforum', permission: 'subforum_create_general_topic', subforumId: 9 }]);
    expect(dependentsOfEndpoint(res.dependencies, '/chronology/create', roles[1], roleChecks, entityChecks, roles))
      .toEqual([{ kind: 'entity', entityType: 'chronology', action: 'create', scope: 'all' }]);
    expect(dependentsOfEndpoint(res.dependencies, '/faction/create', roles[1], roleChecks, entityChecks, roles)).toEqual([]);
  });

  it('counts changed endpoint permissions only', () => {
    const baseline = new Set(['0.user./topic/create', '1.user.subforum_read:4']);
    const current = new Set(['0.admin./topic/create', '1.guest.subforum_read:4']);
    expect(endpointChangeCount(current, baseline)).toBe(2);
    expect(endpointChangeCount(baseline, baseline)).toBe(0);
  });

  it('marks cells the page ticked itself', () => {
    const rows = roleMatrixRows(PermissionType.Endpoint, res.matrices[PermissionType.Endpoint], roles, new Set(), new Set(['0.user./topic/create']));
    expect(rows[1].cells.map(c => c?.auto)).toEqual([false, true, false]);
  });

  it('lists the endpoints a ticked subforum box lacks, and nothing for unticked boxes', () => {
    const checks = new Set(['1.user.subforum_create_general_topic:4', '1.admin.subforum_create_general_topic:4', '0.admin./topic/create']);
    const row = subforumRows(res.matrices[PermissionType.Subforum], 4, roles, checks, res.dependencies)
      .find(r => r.key === 'subforum_create_general_topic')!;
    expect(row.cells.map(c => c?.missing)).toEqual([undefined, ['/topic/create'], []]);
  });

  it('lists the endpoints a ticked entity box lacks in the role permissions', () => {
    const create = entityRows(res.entities.types[0], roles, initialEntityChecks(res), res.dependencies, new Set())
      .find(r => r.key === 'create')!;
    expect(create.cells[2]!.missing).toEqual(['/chronology/create']); // user, All: ticked, endpoint missing
    expect(create.cells[0]!.missing).toBeUndefined(); // guest: not ticked
    const withEndpoint = entityRows(res.entities.types[0], roles, initialEntityChecks(res), res.dependencies, new Set(['0.user./chronology/create']));
    expect(withEndpoint.find(r => r.key === 'create')!.cells[2]!.missing).toEqual([]);
  });
});
