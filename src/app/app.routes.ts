import { Routes, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from './services/auth.service';
import {HomeComponent} from './home/home.component';
import {ViewforumComponent} from './viewforum/viewforum.component';
import {ViewtopicComponent} from './viewtopic/viewtopic.component';
import { unsavedChangesGuard } from './guards/unsaved-changes.guard';
import {DirectChatComponent} from './direct-chat/direct-chat.component';
import {AiChatComponent} from './ai-chat/ai-chat.component';
import {UserProfileComponent} from './user-profile/user-profile.component';
import {TransactionsComponent} from './transactions/transactions.component';
import {CharacterviewComponent} from './characterview/characterview.component';
import {CharacterListComponent} from './character-list/character-list.component';
import {EpisodeListComponent} from './episode-list/episode-list.component';
import {LoginComponent} from './login/login.component';
import {RegisterComponent} from './register/register.component';
import {AdminWrapperComponent} from './admin/admin-wrapper/admin-wrapper.component';
import { AbsenceListComponent } from './absence-list/absence-list.component';
import { AutoArchiveComponent } from './auto-archive/auto-archive.component';
import { ShopComponent } from './shop/shop.component';
import {PostTopComponent} from './post-top/post-top.component';
import {WantedCharacterListComponent} from './wanted-character-list/wanted-character-list.component';
import {PreviewComponent} from './preview/preview.component';
import { UserListComponent } from './user-list/user-list.component';
import { SettingsComponent } from './settings/settings.component';
import { ActiveTopicsComponent } from './active-topics/active-topics.component';
import { TopicSubscriptionsComponent } from './topic-subscriptions/topic-subscriptions.component';
import { ArcListComponent } from './arc-list/arc-list.component';
import { ArcFormComponent } from './arc-form/arc-form.component';
import { ArcDetailComponent } from './arc-detail/arc-detail.component';
import { NpcFormComponent } from './npc-form/npc-form.component';
import { NpcDetailComponent } from './npc-detail/npc-detail.component';
import { MaskPageComponent } from './mask-page/mask-page.component';
import { RecoveryCodesComponent } from './recovery-codes/recovery-codes.component';
import { SettingsRestorationCodesComponent } from './settings-restoration-codes/settings-restoration-codes.component';
import { RestorePasswordComponent } from './restore-password/restore-password.component';
import { WipeOutMyUserComponent } from './wipe-out-my-user/wipe-out-my-user.component';
import { adminGuard } from './guards/admin.guard';
import { privateKeyGuard } from './guards/private-key.guard';
import { aiChatGuard } from './guards/ai-chat.guard';
import { CharacterFieldListComponent } from './character-field-list/character-field-list.component';
import { ActiveUsersComponent } from './active-users/active-users.component';
import { SearchComponent } from './search/search.component';
import { PostPageComponent } from './post-page/post-page.component';
import { UserPostsComponent } from './user-posts/user-posts.component';
import { CharacterPostsComponent } from './character-posts/character-posts.component';
import { LorePageComponent } from './lore-page/lore-page.component';
import { LoreNavigationEditComponent } from './lore-navigation-edit/lore-navigation-edit.component';
import { NotFoundComponent } from './error-pages/not-found/not-found.component';
import { ForbiddenComponent } from './error-pages/forbidden/forbidden.component';
import { ServerErrorComponent } from './error-pages/server-error/server-error.component';



export const routes: Routes = [
  {
    path: '',
    component: HomeComponent,
    title: 'Home page',
    data: { pageId: 'pun-index' }
  },
  {
    path: 'login',
    component: LoginComponent,
    data: { pageId: 'pun-login' }
  },
  {
    path: 'restore-password',
    component: RestorePasswordComponent,
    title: 'Restore Password',
    data: { pageId: 'pun-restore-password' }
  },
  {
    path: 'wipe-out-my-user',
    component: WipeOutMyUserComponent,
    title: 'Delete My Account',
    data: { pageId: 'pun-wipe-out-my-user' }
  },
  {
    path: 'register',
    component: RegisterComponent,
    data: { pageId: 'pun-register' }
  },
  {
    path: 'recovery-codes',
    component: RecoveryCodesComponent,
    title: 'Recovery Codes',
    data: { pageId: 'pun-recovery-codes' }
  },
  {
    path: 'restoration-codes',
    component: SettingsRestorationCodesComponent,
    title: 'Recovery Codes Settings',
    data: { pageId: 'pun-restoration-codes' }
  },
  {
    path: 'direct-chat',
    component: DirectChatComponent,
    canActivate: [privateKeyGuard],
    data: { pageId: 'pun-direct-chat' }
  },
  {
    path: 'direct-chat/:chat_id',
    component: DirectChatComponent,
    canActivate: [privateKeyGuard],
    data: { pageId: 'pun-direct-chat' }
  },
  {
    path: 'ai-chat',
    component: AiChatComponent,
    canActivate: [aiChatGuard],
    title: 'AI Chat',
    data: { pageId: 'pun-ai-chat' }
  },
  {
    path: 'settings',
    component: SettingsComponent,
    title: 'Settings',
    data: { pageId: 'pun-settings' }
  },
  {
    path: 'viewforum/:id',
    component: ViewforumComponent,
    title: 'View Forum',
    data: { pageId: 'pun-viewforum' }
  },
  {
    path: 'topic-create',
    loadComponent: () => import('./topic-create/topic-create.component').then(m => m.TopicCreateComponent),
    title: 'Create Topic',
    data: { pageId: 'pun-create-topic' }
  },
  {
    path: 'lore-topic-create',
    loadComponent: () => import('./topic-create/topic-create.component').then(m => m.TopicCreateComponent),
    title: 'Create Lore Topic',
    data: { pageId: 'pun-create-topic', createEndpoint: 'lore-topic/create' }
  },
  {
    path: 'episode-create',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./episode-create/episode-create.component').then(m => m.EpisodeCreateComponent),
    title: 'Create Scene',
    data: { pageId: 'pun-create-episode' }
  },
  {
    path: 'preview',
    component: PreviewComponent,
    title: 'Preview',
    data: { pageId: 'pun-preview' }
  },
  {
    path: 'character-create',
    loadComponent: () => import('./character-create/character-create.component').then(m => m.CharacterCreateComponent),
    title: 'Create Character',
    data: { pageId: 'pun-create-character' }
  },
  {
    path: 'wanted-character-create',
    loadComponent: () => import('./wanted-character-create/wanted-character-create.component').then(m => m.WantedCharacterCreateComponent),
    title: 'Create Wanted Character',
    data: { pageId: 'pun-create-wanted-character' }
  },
  {
    path: 'viewtopic/:id',
    component: ViewtopicComponent,
    canDeactivate: [unsavedChangesGuard],
    data: { pageId: 'pun-viewtopic' }
  },
  {
    path: 'post-top/:id',
    component: PostTopComponent,
    title: 'Post Top',
    data: { pageId: 'pun-post-top' }
  },
  {
    path: 'profile/:id',
    component: UserProfileComponent,
    title: 'User Profile',
    data: { pageId: 'pun-profile' }
  },
  {
    path: 'profile/:id/posts',
    component: UserPostsComponent,
    title: 'User Posts',
    data: { pageId: 'pun-user-posts' }
  },
  {
    path: 'profile/:user_id/transactions',
    component: TransactionsComponent,
    title: 'Transactions',
    data: { pageId: 'pun-transactions' }
  },
  {
    path: 'character/:id',
    component: CharacterviewComponent,
    title: 'Character',
    data: { pageId: 'pun-character' }
  },
  {
    path: 'character/:id/posts',
    component: CharacterPostsComponent,
    title: 'Character Posts',
    data: { pageId: 'pun-character-posts' }
  },
  {
    path: 'character-list',
    component: CharacterListComponent,
    title: 'Character List',
    data: { pageId: 'pun-character-list' }
  },
  {
    path: 'faction/:id',
    loadComponent: () => import('./faction-page/faction-page.component').then(m => m.FactionPageComponent),
    title: 'Faction',
    data: { pageId: 'pun-faction' }
  },
  {
    path: 'chronologies',
    loadComponent: () => import('./chronology-list/chronology-list.component').then(m => m.ChronologyListComponent),
    title: 'Chronologies',
    data: { pageId: 'pun-chronology-list' }
  },
  {
    path: 'my-playlists',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./my-playlists/my-playlists.component').then(m => m.MyPlaylistsComponent),
    title: 'My playlists',
    data: { pageId: 'pun-my-playlists' }
  },
  {
    path: 'playlist/:id',
    loadComponent: () => import('./playlist-page/playlist-page.component').then(m => m.PlaylistPageComponent),
    title: 'Playlist',
    data: { pageId: 'pun-playlist' }
  },
  {
    path: 'chronology/:id',
    loadComponent: () => import('./chronology-timeline/chronology-timeline.component').then(m => m.ChronologyTimelineComponent),
    title: 'Chronology',
    data: { pageId: 'pun-chronology' }
  },
  {
    path: 'character-field-list/:field',
    component: CharacterFieldListComponent,
    title: 'Character Field List',
    data: { pageId: 'pun-character-field-list' }
  },
  {
    path: 'user-list',
    component: UserListComponent,
    title: 'User List',
    data: { pageId: 'pun-user-list' }
  },
  {
    path: 'episode-list',
    component: EpisodeListComponent,
    title: 'Scene List',
    data: { pageId: 'pun-episode-list' }
  },
  {
    path: 'wanted-character-list',
    component: WantedCharacterListComponent,
    title: 'Wanted Characters',
    data: { pageId: 'pun-wanted-character-list' }
  },
  {
    path: 'arc-list',
    component: ArcListComponent,
    title: 'Story Arcs',
    data: { pageId: 'pun-arc-list' }
  },
  {
    path: 'arc/create',
    component: ArcFormComponent,
    title: 'Create Story Arc',
    data: { pageId: 'pun-arc-create' }
  },
  {
    path: 'arc/:id/edit',
    component: ArcFormComponent,
    title: 'Edit Story Arc',
    data: { pageId: 'pun-arc-edit' }
  },
  {
    path: 'arc/:id',
    component: ArcDetailComponent,
    title: 'Story Arc',
    data: { pageId: 'pun-arc-detail' }
  },
  {
    path: 'npc/create',
    component: NpcFormComponent,
    title: 'Create NPC',
    data: { pageId: 'pun-npc-create' }
  },
  {
    path: 'npc/:id/edit',
    component: NpcFormComponent,
    title: 'Edit NPC',
    data: { pageId: 'pun-npc-edit' }
  },
  {
    path: 'npc/:id',
    component: NpcDetailComponent,
    title: 'NPC',
    data: { pageId: 'pun-npc-detail' }
  },
  {
    path: 'active-topics',
    component: ActiveTopicsComponent,
    title: 'Active Topics',
    data: { pageId: 'pun-active-topics' }
  },
  {
    path: 'subscriptions',
    component: TopicSubscriptionsComponent,
    title: 'My Subscriptions',
    data: { pageId: 'pun-subscriptions' }
  },
  {
    path: 'user-dashboard',
    loadComponent: () => import('./user-dashboard/user-dashboard.component').then(m => m.UserDashboardComponent),
    title: 'Dashboard',
    data: { pageId: 'pun-user-dashboard', noWrapper: true }
  },
  {
    path: 'active-users',
    component: ActiveUsersComponent,
    title: 'Active Users',
    data: { pageId: 'pun-active-users' }
  },
  {
    path: 'absence-list',
    component: AbsenceListComponent,
    title: 'Absences',
    data: { pageId: 'pun-absence-list' }
  },
  {
    path: 'auto-archive',
    component: AutoArchiveComponent,
    title: 'Auto Archive',
    data: { pageId: 'pun-auto-archive' }
  },
  {
    path: 'shop',
    component: ShopComponent,
    title: 'Shop',
    data: { pageId: 'pun-shop' }
  },
  {
    path: 'game-stats',
    loadComponent: () => import('./game-stats/game-stats.component').then(m => m.GameStatsComponent),
    title: 'Game Stats',
    data: { pageId: 'pun-game-stats' }
  },
  {
    path: 'character-profile-update/:id',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./character-profile-edit/character-profile-edit.component').then(m => m.CharacterProfileEditComponent),
    title: 'Update Character Profile',
    data: { pageId: 'pun-character-profile-update' }
  },
  {
    path: 'mask/:id',
    component: MaskPageComponent,
    title: 'Mask',
    data: { pageId: 'pun-mask' }
  },
  {
    path: 'admin',
    component: AdminWrapperComponent,
    canActivate: [adminGuard],
    data: { pageId: 'pun-admin' },
    children: [
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full'
      },
      {
        path: 'dashboard',
        loadComponent: () => import('./admin/admin-dashboard/admin-dashboard.component').then(m => m.AdminDashboardComponent),
        title: 'Admin - Dashboard'
      },
      {
        path: 'character-template',
        loadComponent: () => import('./admin/character-template-edit/character-template-edit.component').then(m => m.CharacterTemplateEditComponent),
        title: 'Admin - Character Template'
      },
      {
        path: 'episode-template',
        loadComponent: () => import('./admin/episode-template-edit/episode-template-edit.component').then(m => m.EpisodeTemplateEditComponent),
        title: 'Admin - Scene Template'
      },
      {
        path: 'character-profile-template',
        loadComponent: () => import('./admin/character-profile-template-edit/character-profile-template-edit.component').then(m => m.CharacterProfileTemplateEditComponent),
        title: 'Admin - Character Profile Template'
      },
      {
        path: 'settings',
        loadComponent: () => import('./admin/admin-settings/admin-settings.component').then(m => m.AdminSettingsComponent),
        title: 'Admin - Settings'
      },
      {
        path: 'factions',
        loadComponent: () => import('./admin/admin-factions/admin-factions.component').then(m => m.AdminFactionsComponent),
        title: 'Admin - Factions'
      },
      {
        path: 'faction-settings',
        loadComponent: () => import('./admin/admin-faction-settings/admin-faction-settings.component').then(m => m.AdminFactionSettingsComponent),
        title: 'Admin - Faction Settings'
      },
      {
        path: 'faction/:faction_id/free-format-date',
        loadComponent: () => import('./admin/admin-faction-free-format-date/admin-faction-free-format-date.component').then(m => m.AdminFactionFreeFormatDateComponent),
        title: 'Admin - Faction Date Fields'
      },
      {
        path: 'calendars',
        loadComponent: () => import('./admin/admin-calendar-list/admin-calendar-list.component').then(m => m.AdminCalendarListComponent),
        title: 'Admin - Calendars'
      },
      {
        path: 'calendar/:id',
        loadComponent: () => import('./admin/admin-calendar-edit/admin-calendar-edit.component').then(m => m.AdminCalendarEditComponent),
        title: 'Admin - Calendar'
      },
      {
        path: 'permissions',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./admin/permission-matrix/permission-matrix.component').then(m => m.PermissionMatrixComponent),
        title: 'Admin - Permissions'
      },
      {
        path: 'character-claims',
        loadComponent: () => import('./admin/character-claims/character-claims.component').then(m => m.CharacterClaimsComponent),
        title: 'Admin - Character Claims'
      },
      {
        path: 'wanted-character-template',
        loadComponent: () => import('./admin/wanted-character-template-edit/wanted-character-template-edit.component').then(m => m.WantedCharacterTemplateEditComponent),
        title: 'Admin - Wanted Character Template'
      },
      {
        path: 'subforums',
        loadComponent: () => import('./admin/admin-subforums/admin-subforums.component').then(m => m.AdminSubforumsComponent),
        title: 'Admin - Subforums'
      },
      {
        path: 'topic-commander',
        loadComponent: () => import('./admin/topic-commander/topic-commander.component').then(m => m.TopicCommanderComponent),
        title: 'Admin - Topic Commander'
      },
      {
        path: 'move-posts',
        loadComponent: () => import('./admin/admin-move-posts/admin-move-posts.component').then(m => m.AdminMovePostsComponent),
        title: 'Admin - Move Posts'
      },
      {
        path: 'users',
        loadComponent: () => import('./admin/admin-users/admin-users.component').then(m => m.AdminUsersComponent),
        title: 'Admin - Users'
      },
      {
        path: 'characters',
        loadComponent: () => import('./admin/admin-characters/admin-characters.component').then(m => m.AdminCharactersComponent),
        title: 'Admin - Characters'
      },
      {
        path: 'create-user',
        loadComponent: () => import('./admin/admin-create-user/admin-create-user.component').then(m => m.AdminCreateUserComponent),
        title: 'Admin - Create User'
      },
      {
        path: 'widget-panels',
        loadComponent: () => import('./admin/admin-widget-panels/admin-widget-panels.component').then(m => m.AdminWidgetPanelsComponent),
        title: 'Admin - Widget Panels'
      },
      {
        path: 'widget-panels/:key',
        loadComponent: () => import('./admin/admin-widget-panel-edit/admin-widget-panel-edit.component').then(m => m.AdminWidgetPanelEditComponent),
        title: 'Admin - Edit Widget Panel'
      },
      {
        path: 'widgets',
        loadComponent: () => import('./admin/admin-widgets/admin-widgets.component').then(m => m.AdminWidgetsComponent),
        title: 'Admin - Widgets'
      },
      {
        path: 'widget/new',
        loadComponent: () => import('./admin/admin-widget-edit/admin-widget-edit.component').then(m => m.AdminWidgetEditComponent),
        title: 'Admin - Create Widget'
      },
      {
        path: 'widget/:id',
        loadComponent: () => import('./admin/admin-widget-edit/admin-widget-edit.component').then(m => m.AdminWidgetEditComponent),
        title: 'Admin - Edit Widget'
      },
      {
        path: 'design',
        loadComponent: () => import('./admin/admin-design/admin-design.component').then(m => m.AdminDesignComponent),
        title: 'Admin - Design'
      },
      {
        path: 'frontend-templates',
        loadComponent: () => import('./admin/admin-frontend-templates/admin-frontend-templates.component').then(m => m.AdminFrontendTemplatesComponent),
        title: 'Admin - Custom Templates'
      },
      {
        path: 'frontend-templates/component-default',
        loadComponent: () => import('./admin/admin-component-template/admin-component-template.component').then(m => m.AdminComponentTemplateComponent),
        data: { readonly: true },
        title: 'Admin - Component Template (Default)'
      },
      {
        path: 'frontend-templates/component-create',
        loadComponent: () => import('./admin/admin-component-template/admin-component-template.component').then(m => m.AdminComponentTemplateComponent),
        data: { create: true },
        canDeactivate: [unsavedChangesGuard],
        title: 'Admin - New Component Template'
      },
      {
        path: 'frontend-templates/component-edit',
        loadComponent: () => import('./admin/admin-component-template/admin-component-template.component').then(m => m.AdminComponentTemplateComponent),
        data: { edit: true },
        canDeactivate: [unsavedChangesGuard],
        title: 'Admin - Edit Component Template Version'
      },
      {
        path: 'frontend-templates/designs',
        loadComponent: () => import('./admin/admin-component-template-designs/admin-component-template-designs.component').then(m => m.AdminComponentTemplateDesignsComponent),
        title: 'Admin - Component Templates'
      },
      {
        path: 'frontend-templates/design',
        loadComponent: () => import('./admin/admin-component-template-design-versions/admin-component-template-design-versions.component').then(m => m.AdminComponentTemplateDesignVersionsComponent),
        canDeactivate: [unsavedChangesGuard],
        title: 'Admin - Component Template Versions'
      },
      {
        path: 'additional-navlinks',
        loadComponent: () => import('./admin/admin-additional-navlinks/admin-additional-navlinks.component').then(m => m.AdminAdditionalNavlinksComponent),
        title: 'Admin - Additional Navlinks'
      },
      {
        path: 'features',
        loadComponent: () => import('./admin/admin-features/admin-features.component').then(m => m.AdminFeaturesComponent),
        title: 'Admin - Features'
      },
      {
        path: 'features/currency',
        loadComponent: () => import('./admin/admin-currency/admin-currency.component').then(m => m.AdminCurrencyComponent),
        title: 'Admin - Currency'
      },
      {
        path: 'features/post_top',
        loadComponent: () => import('./admin/admin-post-top/admin-post-top.component').then(m => m.AdminPostTopComponent),
        title: 'Admin - Post Top'
      },
      {
        path: 'features/puzzles',
        loadComponent: () => import('./admin/admin-puzzles/admin-puzzles.component').then(m => m.AdminPuzzlesComponent),
        title: 'Admin - Puzzles'
      },
      {
        path: 'features/puzzle/:id',
        loadComponent: () => import('./admin/admin-puzzle-edit/admin-puzzle-edit.component').then(m => m.AdminPuzzleEditComponent),
        title: 'Admin - Edit Puzzle'
      },
      {
        path: 'backup',
        loadComponent: () => import('./admin/admin-backup/admin-backup.component').then(m => m.AdminBackupComponent),
        title: 'Admin - Backup',
        canActivate: [() => {
          const auth = inject(AuthService);
          const router = inject(Router);
          return auth.hasPermission('show_admin_backup') || router.createUrlTree(['/403']);
        }]
      },
      {
        path: 'ai-models',
        loadComponent: () => import('./admin/admin-ai-models/admin-ai-models.component').then(m => m.AdminAiModelsComponent),
        title: 'Admin - AI Models',
        canActivate: [() => {
          const auth = inject(AuthService);
          const router = inject(Router);
          return auth.hasPermission('show_admin_ai_models') || router.createUrlTree(['/403']);
        }]
      },
      {
        path: 'ai-model/:id',
        loadComponent: () => import('./admin/admin-ai-model-edit/admin-ai-model-edit.component').then(m => m.AdminAiModelEditComponent),
        title: 'Admin - AI Model',
        canActivate: [() => {
          const auth = inject(AuthService);
          const router = inject(Router);
          return auth.hasPermission('show_admin_ai_models') || router.createUrlTree(['/403']);
        }]
      },
      {
        path: 'reactions',
        loadComponent: () => import('./admin/admin-reactions/admin-reactions.component').then(m => m.AdminReactionsComponent),
        title: 'Admin - Reactions'
      },
      {
        path: 'smiles',
        loadComponent: () => import('./admin/admin-smiles/admin-smiles.component').then(m => m.AdminSmilesComponent),
        title: 'Admin - Smiles'
      },
      {
        path: 'locales',
        loadComponent: () => import('./admin/admin-locales/admin-locales.component').then(m => m.AdminLocalesComponent),
        title: 'Admin - Locales'
      },
      {
        path: 'search',
        loadComponent: () => import('./admin/admin-search/admin-search.component').then(m => m.AdminSearchComponent),
        title: 'Admin - Search'
      },
      {
        path: 'ai-index',
        loadComponent: () => import('./admin/admin-ai-index/admin-ai-index.component').then(m => m.AdminAiIndexComponent),
        title: 'Admin - AI Index'
      },
      {
        path: 'ai-index-settings',
        loadComponent: () => import('./admin/admin-ai-index-settings/admin-ai-index-settings.component').then(m => m.AdminAiIndexSettingsComponent),
        title: 'Admin - AI Index Settings'
      },
      {
        path: 'ai-agents',
        loadComponent: () => import('./admin/admin-ai-agents/admin-ai-agents.component').then(m => m.AdminAiAgentsComponent),
        title: 'Admin - AI Agents'
      },
      {
        path: 'ai-agents/:id',
        loadComponent: () => import('./admin/admin-ai-agent/admin-ai-agent.component').then(m => m.AdminAiAgentComponent),
        title: 'Admin - AI Agent'
      },
      {
        path: 'ai-agent-implementation/:id',
        loadComponent: () => import('./admin/admin-ai-agent-implementation-edit/admin-ai-agent-implementation-edit.component').then(m => m.AdminAiAgentImplementationEditComponent),
        title: 'Admin - AI Agent Implementation'
      },
      {
        path: 'design-drafts',
        loadComponent: () => import('./admin/admin-design-drafts/admin-design-drafts.component').then(m => m.AdminDesignDraftsComponent),
        title: 'Admin - Design Drafts'
      },
      {
        path: 'design-drafts/:id',
        loadComponent: () => import('./admin/admin-design-draft-edit/admin-design-draft-edit.component').then(m => m.AdminDesignDraftEditComponent),
        title: 'Admin - Edit Design Draft'
      },
      {
        path: 'external-apps',
        loadComponent: () => import('./admin/admin-external-apps/admin-external-apps.component').then(m => m.AdminExternalAppsComponent),
        title: 'Admin - External Apps'
      },
      {
        path: 'external-app/:id',
        loadComponent: () => import('./admin/admin-external-app-edit/admin-external-app-edit.component').then(m => m.AdminExternalAppEditComponent),
        title: 'Admin - External App'
      },
      {
        path: 'workflows',
        loadComponent: () => import('./admin/admin-workflows/admin-workflows.component').then(m => m.AdminWorkflowsComponent),
        title: 'Admin - Workflows'
      },
      {
        path: 'workflow/new',
        loadComponent: () => import('./admin/admin-workflow-edit/admin-workflow-edit.component').then(m => m.AdminWorkflowEditComponent),
        title: 'Admin - Create Workflow'
      },
      {
        path: 'workflow/:id',
        loadComponent: () => import('./admin/admin-workflow-edit/admin-workflow-edit.component').then(m => m.AdminWorkflowEditComponent),
        title: 'Admin - Edit Workflow'
      }
    ]
  },
  {
    path: 'puzzles',
    loadComponent: () => import('./puzzles/puzzles.component').then(m => m.PuzzlesComponent),
    title: 'Puzzles',
    data: { pageId: 'pun-puzzles' }
  },
  {
    path: 'puzzle/:id',
    loadComponent: () => import('./puzzle-view/puzzle-view.component').then(m => m.PuzzleViewComponent),
    title: 'Puzzle',
    data: { pageId: 'pun-puzzle' }
  },
  {
    path: 'user/:id/puzzle-achievements',
    loadComponent: () => import('./puzzle-achievements/puzzle-achievements.component').then(m => m.PuzzleAchievementsComponent),
    title: 'Puzzle Achievements',
    data: { pageId: 'pun-puzzle-achievements' }
  },
  {
    path: 'migration-list',
    loadComponent: () => import('./migration-list/migration-list.component').then(m => m.MigrationListComponent),
    title: 'User Data Migrations',
    data: { pageId: 'pun-migration-list' }
  },
  {
    path: 'migration-create',
    loadComponent: () => import('./create-user-data-migration/create-user-data-migration.component').then(m => m.CreateUserDataMigrationComponent),
    title: 'Create Migration',
    data: { pageId: 'pun-migration-create' }
  },
  {
    path: 'migration/:id',
    loadComponent: () => import('./user-data-migration/user-data-migration.component').then(m => m.UserDataMigrationComponent),
    title: 'User Data Migration',
    data: { pageId: 'pun-migration' }
  },
  {
    path: 'search',
    component: SearchComponent,
    title: 'Search'
  },
  {
    path: 'post-page/:id',
    component: PostPageComponent,
    data: { pageId: 'pun-post-page' }
  },
  {
    path: 'lore/:topicId/page/:postId',
    component: LorePageComponent,
    data: { pageId: 'pun-lore-page' }
  },
  {
    path: 'lore/:id/navigation-edit',
    component: LoreNavigationEditComponent,
    data: { pageId: 'pun-lore-navigation-edit' }
  },
  {
    path: 'interactive-map/:id',
    loadComponent: () => import('./interactive-map/interactive-map.component').then(m => m.InteractiveMapComponent),
    data: { pageId: 'pun-interactive-map', noWrapper: true }
  },
  {
    path: 'interactive-map-editor',
    loadComponent: () => import('./interactive-map-editor/interactive-map-editor.component').then(m => m.InteractiveMapEditorComponent),
    data: { pageId: 'pun-interactive-map-editor', noWrapper: true }
  },
  {
    path: 'interactive-map-editor/:id',
    loadComponent: () => import('./interactive-map-editor/interactive-map-editor.component').then(m => m.InteractiveMapEditorComponent),
    data: { pageId: 'pun-interactive-map-editor', noWrapper: true }
  },
  {
    path: '403',
    component: ForbiddenComponent,
    title: 'Forbidden',
    data: { pageId: 'pun-403' }
  },
  {
    path: '500',
    component: ServerErrorComponent,
    title: 'Server Error',
    data: { pageId: 'pun-500' }
  },
  {
    path: '**',
    component: NotFoundComponent,
    title: 'Page Not Found',
    data: { pageId: 'pun-404' }
  }
];
