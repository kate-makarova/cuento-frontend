import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, ViewEncapsulation, computed, inject, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { CategoryService } from '../services/category.service';
import { BoardService } from '../services/board.service';
import { UserDashboardService } from '../services/user-dashboard.service';
import { AuthService } from '../services/auth.service';
import { NavlinksSlotDirective } from '../components/navlinks/navlinks-slot.directive';
import { UlinksSlotDirective } from '../components/ulinks/ulinks-slot.directive';
import { Topic } from '../models/Topic';
import { SubforumCreatePermissions } from '../models/UserDashboard';

type CreateKind = Exclude<keyof SubforumCreatePermissions, 'subforum_id'>;

interface CreateLink {
  route: string;
  label: string;
  fid: number;
}

/** The kinds of topics, in the order the subforum page lists its create buttons. */
const CREATE_KINDS: { kind: CreateKind; route: string; label: string }[] = [
  { kind: 'general', route: '/topic-create', label: $localize`:@@topiccreate.generic:Create standard topic` },
  { kind: 'episode', route: '/episode-create', label: $localize`:@@topiccreate.episode:Create game topic` },
  { kind: 'character', route: '/character-create', label: $localize`:@@topiccreate.character:Create character sheet` },
  { kind: 'wanted_character', route: '/wanted-character-create', label: $localize`:@@topiccreate.wantedCharacter:Create wanted character` },
  { kind: 'lore', route: '/lore-topic-create', label: $localize`:@@topiccreate.lore:Create lore topic` },
];

interface SidebarSubforum {
  id: number;
  name: string;
  createLinks: CreateLink[];
  hasNew: boolean;
  unreadCount: number;
  open: boolean;
  topics: Topic[];
  loaded: boolean;
  noTopics: boolean;
  failed: boolean;
}

type NavGroup = 'user' | 'game';

interface SidebarCategory {
  id: number;
  name: string;
  subforums: SidebarSubforum[];
}

/**
 * The dashboard's left menu: "User" (the top nav bar's links) and "Game" (the bottom nav bar's links), then every
 * forum category. Each of these rows opens a panel that slides out to the right; one panel is open at a time.
 * A subforum's panel starts with links to create the kinds of topics the user may create there; the "Game" panel starts
 * with "Create character" and "Add wanted character", each going to the first subforum that allows it.
 */
@Component({
  selector: 'app-dashboard-sidebar',
  standalone: true,
  imports: [RouterLink, NavlinksSlotDirective, UlinksSlotDirective],
  templateUrl: './dashboard-sidebar.component.html',
  styleUrl: './dashboard-sidebar.component.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
  },
})
export class DashboardSidebarComponent implements OnInit {
  private categoryService = inject(CategoryService);
  private boardService = inject(BoardService);
  private dashboardService = inject(UserDashboardService);
  private authService = inject(AuthService);
  private destroyRef = inject(DestroyRef);
  private host = inject(ElementRef<HTMLElement>);

  siteName = computed(() => this.boardService.board().site_name || 'Cuento');
  /** The open panel: a subforum id, or one of the two nav groups. */
  private open = signal<number | NavGroup | null>(null);
  userOpen = computed(() => this.open() === 'user');
  gameOpen = computed(() => this.open() === 'game');
  private topicsById = signal<Readonly<Record<number, Topic[]>>>({});
  private failedIds = signal<ReadonlySet<number>>(new Set());
  private createPermissions = signal<Readonly<Record<number, SubforumCreatePermissions>>>({});

  categories = computed<SidebarCategory[]>(() => {
    const open = this.open();
    const topics = this.topicsById();
    const failed = this.failedIds();
    return this.categoryService.homeCategories().map(category => ({
      id: category.id,
      name: category.name,
      subforums: category.subforums.map(subforum => ({
        id: subforum.id,
        name: subforum.name,
        createLinks: this.createLinks(subforum.id),
        hasNew: !!subforum.has_new_messages,
        unreadCount: subforum.unread_topics ?? 0,
        open: subforum.id === open,
        topics: topics[subforum.id] ?? [],
        loaded: subforum.id in topics,
        noTopics: topics[subforum.id]?.length === 0,
        failed: failed.has(subforum.id),
      })),
    }));
  });

  /** "Create character" and "Add wanted character" for the Game panel, when some visible subforum allows them. */
  gameCreateLinks = computed<CreateLink[]>(() => {
    const links: CreateLink[] = [];
    const character = this.firstSubforumAllowing('character');
    if (character !== undefined) {
      links.push({ route: '/character-create', label: $localize`:@@userDashboard.createCharacter:Create character`, fid: character });
    }
    const wanted = this.firstSubforumAllowing('wanted_character');
    if (wanted !== undefined) {
      links.push({ route: '/wanted-character-create', label: $localize`:@@userDashboard.addWantedCharacter:Add wanted character`, fid: wanted });
    }
    return links;
  });

  ngOnInit() {
    this.categoryService.loadHomeCategories();
    if (this.authService.isAuthenticated()) this.loadCreatePermissions();
  }

  toggle(subforumId: number) {
    if (this.open() === subforumId) {
      this.close();
      return;
    }
    this.open.set(subforumId);
    if (!(subforumId in this.topicsById())) this.loadTopics(subforumId);
  }

  toggleNav(group: NavGroup) {
    this.open.update(open => open === group ? null : group);
  }

  close() {
    this.open.set(null);
  }

  /** The nav links render from their own components, so a click on any link in the panel closes it. */
  onNavPanelClick(event: MouseEvent) {
    if ((event.target as Element).closest('a')) this.close();
  }

  /** A click outside the sidebar closes the open panel. */
  onDocumentClick(event: MouseEvent) {
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  private createLinks(subforumId: number): CreateLink[] {
    const permissions = this.createPermissions()[subforumId];
    if (!permissions) return [];
    return CREATE_KINDS.filter(k => permissions[k.kind]).map(k => ({ route: k.route, label: k.label, fid: subforumId }));
  }

  /** The first subforum, in sidebar order, where the user may create this kind of topic. */
  private firstSubforumAllowing(kind: CreateKind): number | undefined {
    const permissions = this.createPermissions();
    for (const category of this.categoryService.homeCategories()) {
      const subforum = category.subforums.find(s => permissions[s.id]?.[kind]);
      if (subforum) return subforum.id;
    }
    return undefined;
  }

  /** Without these the sidebar just shows no create links, so a failure is not reported. */
  private loadCreatePermissions() {
    this.dashboardService.createPermissions().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.createPermissions.set(Object.fromEntries(list.map(p => [p.subforum_id, p]))),
      error: () => this.createPermissions.set({}),
    });
  }

  private loadTopics(subforumId: number) {
    this.failedIds.update(ids => { const next = new Set(ids); next.delete(subforumId); return next; });
    this.dashboardService.subforumTopics(subforumId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: topics => this.topicsById.update(all => ({ ...all, [subforumId]: topics })),
      error: () => this.failedIds.update(ids => new Set(ids).add(subforumId)),
    });
  }
}
