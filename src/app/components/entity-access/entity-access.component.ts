import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, map, switchMap } from 'rxjs/operators';
import { PermissionService } from '../../services/permission.service';
import { UserService } from '../../services/user.service';
import { CharacterService } from '../../services/character.service';
import { FactionService } from '../../services/faction.service';
import { EntityAccess, EntityGrant, EntitySubjectType } from '../../models/Permission';

export interface SubjectOption {
  id: number;
  name: string;
}

/** A grant as the list shows it: labels resolved in the class, not the template. */
export interface GrantView {
  id: number;
  subjectTypeLabel: string;
  subjectName: string;
  actionLabel: string;
}

const SEARCHED_SUBJECTS: EntitySubjectType[] = ['user', 'character'];

/**
 * Lists and edits who was given access to one chronology, playlist, map, faction, character,
 * character profile, mask, wanted character or scene: a user, a character (its current owner), a faction (owners of its
 * active characters, sub-factions included) or a role. Shown as a lock button that opens the list in
 * a modal; the list is loaded on opening. Each change is saved at once, so there is nothing unsaved
 * to guard.
 */
@Component({
  selector: 'app-entity-access',
  templateUrl: './entity-access.component.html',
  styleUrl: './entity-access.component.css',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class EntityAccessComponent {
  private permissionService = inject(PermissionService);
  private userService = inject(UserService);
  private characterService = inject(CharacterService);
  private factionService = inject(FactionService);
  private destroyRef = inject(DestroyRef);

  readonly entityType = input.required<string>();
  readonly entityId = input.required<number>();

  readonly open = signal(false);
  readonly access = signal<EntityAccess | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);

  readonly subjectType = signal<EntitySubjectType>('user');
  readonly searchTerm = signal('');
  readonly searchResults = signal<SubjectOption[]>([]);
  readonly subject = signal<SubjectOption | null>(null);
  readonly action = signal<string>('');

  readonly subjectTypes: { value: EntitySubjectType; label: string }[] = [
    { value: 'user', label: $localize`:@@entityAccess.subjectUser:User` },
    { value: 'character', label: $localize`:@@entityAccess.subjectCharacter:Character` },
    { value: 'faction', label: $localize`:@@entityAccess.subjectFaction:Faction` },
    { value: 'role', label: $localize`:@@entityAccess.subjectRole:Role` },
  ];

  readonly isSearched = computed(() => SEARCHED_SUBJECTS.includes(this.subjectType()));
  readonly listedSubjects = computed<SubjectOption[]>(() => {
    if (this.subjectType() === 'role') return this.access()?.roles ?? [];
    if (this.subjectType() === 'faction') return this.factionService.factions().map(f => ({ id: f.id, name: f.name }));
    return [];
  });
  readonly actions = computed(() => this.access()?.actions ?? []);
  readonly grants = computed<GrantView[]>(() => (this.access()?.grants ?? []).map(g => this.grantView(g)));
  readonly canAdd = computed(() => this.subject() !== null && this.action() !== '' && !this.busy());

  private readonly searches = new Subject<string>();
  private loading?: Subscription;

  constructor() {
    // Another entity in the same component (e.g. the next topic) closes the modal opened for the last one.
    effect(() => {
      this.entityType();
      this.entityId();
      untracked(() => this.closeModal());
    });
    this.searches.pipe(
      debounceTime(200),
      distinctUntilChanged(),
      switchMap(term => this.search(term)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(results => this.searchResults.set(results));
  }

  openModal() {
    this.open.set(true);
    this.load(this.entityType(), this.entityId());
  }

  @HostListener('document:keydown.escape')
  closeModal() {
    this.loading?.unsubscribe();
    this.open.set(false);
    this.access.set(null);
    this.error.set(null);
    this.subject.set(null);
    this.searchTerm.set('');
    this.searchResults.set([]);
  }

  setSubjectType(type: string) {
    this.subjectType.set(type as EntitySubjectType);
    this.subject.set(null);
    this.searchTerm.set('');
    this.searchResults.set([]);
    if (type === 'faction' && this.factionService.factions().length === 0) this.factionService.loadFactions();
  }

  onSearch(term: string) {
    this.searchTerm.set(term);
    this.subject.set(null);
    this.searches.next(term.trim());
  }

  pickSearched(option: SubjectOption) {
    this.subject.set(option);
    this.searchTerm.set(option.name);
    this.searchResults.set([]);
  }

  pickListed(id: string) {
    this.subject.set(this.listedSubjects().find(s => s.id === +id) ?? null);
  }

  setAction(action: string) {
    this.action.set(action);
  }

  add() {
    const subject = this.subject();
    if (!subject || !this.canAdd()) return;
    this.run(this.permissionService.grantEntityAccess(this.entityType(), this.entityId(), this.subjectType(), subject.id, this.action()),
      () => {
        this.subject.set(null);
        this.searchTerm.set('');
      });
  }

  remove(grantId: number) {
    this.run(this.permissionService.revokeEntityAccess(grantId));
  }

  private load(type: string, id: number) {
    this.access.set(null);
    this.loading?.unsubscribe();
    this.loading = this.permissionService.getEntityAccess(type, id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: access => this.setAccess(access),
      error: err => this.fail(err),
    });
  }

  private run(request: Observable<EntityAccess>, done?: () => void) {
    this.busy.set(true);
    this.error.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: access => {
        this.busy.set(false);
        this.setAccess(access);
        done?.();
      },
      error: err => {
        this.busy.set(false);
        this.fail(err);
      },
    });
  }

  private setAccess(access: EntityAccess) {
    this.access.set(access);
    if (!access.actions.some(a => a.action === this.action())) this.action.set(access.actions[0]?.action ?? '');
  }

  private fail(err: { error?: { error?: string } }) {
    this.error.set(err?.error?.error ?? $localize`:@@entityAccess.failed:Something went wrong. Please try again.`);
  }

  private search(term: string): Observable<SubjectOption[]> {
    if (term === '') return of([]);
    if (this.subjectType() === 'user') {
      return this.userService.searchUsers(term).pipe(map(users => users.map(u => ({ id: u.id, name: u.username }))));
    }
    return this.characterService.searchCharacters(term).pipe(map(characters => characters.map(c => ({ id: c.id, name: c.name }))));
  }

  private grantView(g: EntityGrant): GrantView {
    return {
      id: g.id,
      subjectTypeLabel: this.subjectTypes.find(t => t.value === g.subject_type)?.label ?? g.subject_type,
      subjectName: g.subject_name,
      actionLabel: this.access()?.actions.find(a => a.action === g.action)?.label ?? g.action,
    };
  }
}
