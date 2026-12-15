import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { UserDashboardService } from '../services/user-dashboard.service';
import { UserService } from '../services/user.service';
import { DashboardTab } from '../models/UserDashboard';
import { UserProfileResponse } from '../models/User';
import { NotificationsComponent } from '../components/notifications/notifications.component';
import { UserSummaryComponent } from '../components/user-summary/user-summary.component';
import { UserEditModalComponent } from '../components/user-edit-modal/user-edit-modal.component';
import { DashboardSidebarComponent } from './dashboard-sidebar.component';
import { DashboardTabContentComponent } from './dashboard-tab-content.component';

/** The user-centred main page: notifications, one tab per active character or mask, and a left menu. */
@Component({
  selector: 'app-user-dashboard',
  host: { class: 'pun-page' },
  standalone: true,
  imports: [
    RouterLink, NotificationsComponent, UserSummaryComponent, UserEditModalComponent, DashboardSidebarComponent,
    DashboardTabContentComponent,
  ],
  templateUrl: './user-dashboard.component.html',
  styleUrl: './user-dashboard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserDashboardComponent implements OnInit {
  private authService = inject(AuthService);
  private dashboardService = inject(UserDashboardService);
  private userService = inject(UserService);
  private destroyRef = inject(DestroyRef);

  isAuthenticated = this.authService.isAuthenticated;
  profile = signal<UserProfileResponse | null>(null);
  showEditUserModal = signal(false);
  editUserId = computed(() => this.showEditUserModal() ? this.profile()?.user_id ?? null : null);
  tabs = signal<DashboardTab[]>([]);
  tabsLoaded = signal(false);
  tabsFailed = signal(false);
  noTabs = computed(() => this.tabsLoaded() && this.tabs().length === 0);
  private selectedKey = signal<string | null>(null);
  /** The selected tab, or the first one until the user picks another. */
  selectedTab = computed(() => {
    const tabs = this.tabs();
    return tabs.find(t => this.tabKey(t) === this.selectedKey()) ?? tabs[0] ?? null;
  });
  tabViews = computed(() => {
    const selected = this.selectedTab();
    return this.tabs().map(tab => ({
      tab,
      key: this.tabKey(tab),
      active: tab === selected,
      isMask: tab.kind === 'mask',
      placeholderIcon: tab.kind === 'mask' ? 'bi bi-incognito' : 'bi bi-person-fill',
    }));
  });

  ngOnInit() {
    if (!this.isAuthenticated()) return;
    this.loadProfile();
    this.dashboardService.tabs().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: tabs => {
        this.tabs.set(tabs);
        this.tabsLoaded.set(true);
      },
      error: () => this.tabsFailed.set(true),
    });
  }

  onUserDataSaved() {
    this.showEditUserModal.set(false);
    this.loadProfile();
  }

  select(tab: DashboardTab) {
    this.selectedKey.set(this.tabKey(tab));
  }

  private loadProfile() {
    const userId = this.authService.currentUser()?.id;
    if (!userId) return;
    this.userService.loadUserProfile(userId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: profile => this.profile.set(profile),
      error: () => this.profile.set(null),
    });
  }

  private tabKey(tab: DashboardTab): string {
    return `${tab.kind}-${tab.id}`;
  }
}
