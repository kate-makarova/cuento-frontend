import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';

import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GlobalSettingsService } from '../../services/global-settings.service';
import { AuthService } from '../../services/auth.service';
import { BoardService } from '../../services/board.service';
import { Setting } from '../../models/Setting';
import { SaveButtonComponent } from '../save-button/save-button.component';

type SaveState = 'idle' | 'loading' | 'success' | 'error';

interface SettingGroup {
  legend: string;
  names: string[];
  /** The group only takes effect while image uploading is enabled. */
  requiresImageUploading?: boolean;
}

const GENERAL_SETTING_GROUPS: SettingGroup[] = [
  {
    legend: $localize`:@@adminSettings.groupGeneral:General`,
    names: ['site_name', 'domain', 'posts_per_page', 'visual_navlinks_after_header_panel', 'global_free_format_date_id', 'user_avatar_width', 'user_avatar_height', 'user_avatar_less', 'character_avatar_width', 'character_avatar_height'],
  },
  {
    legend: $localize`:@@adminSettings.groupUserSmiles:User smiles`,
    names: ['allow_custom_user_smiles', 'resize_custom_user_smiles', 'custom_user_smile_size'],
    requiresImageUploading: true,
  },
  {
    legend: $localize`:@@adminSettings.groupAutoArchiving:Auto archiving`,
    names: ['auto_archiving_enabled', 'auto_archiving_days', 'auto_archiving_show_page_link'],
  },
  {
    legend: $localize`:@@adminSettings.groupClaimsFactions:Claims and factions`,
    names: [
      'allow_guests_create_claims',
      'allow_users_create_claims',
      'allow_wanted_for_claims',
      'allow_guests_create_factions',
      'allow_users_create_factions',
      'allow_add_faction',
      'use_character_list_order',
    ],
  },
  {
    legend: $localize`:@@adminSettings.groupAbsences:Absences`,
    names: ['absence_max_days', 'absence_cooldown_days'],
  },
  {
    legend: $localize`:@@adminSettings.groupRating:Rating`,
    names: ['use_rating_system', 'site_max_rating', 'blur_content_starting_from_rate', 'show_content_warnings'],
  },
];

const ALL_GENERAL_SETTING_NAMES = new Set(GENERAL_SETTING_GROUPS.flatMap(g => g.names));

const IMAGE_UPLOAD_SETTING_NAMES = new Set([
  'use_image_uploading',
  'image_hosting',
  'imgbb_api_key',
  'use_image_proxy',
]);

// Settings stored as 'y' / 'n', rendered as a toggle instead of a text input.
const TOGGLE_SETTING_NAMES = new Set([
  'visual_navlinks_after_header_panel',
  'user_avatar_less',
  'allow_custom_user_smiles',
  'resize_custom_user_smiles',
  'auto_archiving_enabled',
  'auto_archiving_show_page_link',
  'allow_guests_create_claims',
  'allow_users_create_claims',
  'allow_guests_create_factions',
  'allow_users_create_factions',
  'allow_add_faction',
  'use_character_list_order',
  'use_rating_system',
  'show_content_warnings',
  'use_image_uploading',
  'use_image_proxy',
  'openrouter_use_free_only',
]);

const SUPERADMIN_SETTING_NAMES = ['model_pool_source', 'openrouter_api_key', 'openrouter_use_free_only'];

const SETTING_LABELS: Record<string, string> = {
  global_free_format_date_id: $localize`:@@adminSettings.global_free_format_date_id:Global free-format date`,
  absence_max_days: $localize`:@@adminSettings.absence_max_days:Maximum absence days`,
  absence_cooldown_days: $localize`:@@adminSettings.absence_cooldown_days:Absence cooldown days`,
  site_name: $localize`:@@adminSettings.site_name:Site name`,
  domain: $localize`:@@adminSettings.domain:Domain`,
  posts_per_page: $localize`:@@adminSettings.posts_per_page:Posts per page`,
  visual_navlinks_after_header_panel: $localize`:@@adminSettings.visual_navlinks_after_header_panel:Render navlinks after header panel`,
  user_avatar_width: $localize`:@@adminSettings.user_avatar_width:Avatar width`,
  user_avatar_height: $localize`:@@adminSettings.user_avatar_height:Avatar height`,
  user_avatar_less: $localize`:@@adminSettings.user_avatar_less:Allow smaller user avatar`,
  character_avatar_width: $localize`:@@adminSettings.character_avatar_width:Character sheet avatar width`,
  character_avatar_height: $localize`:@@adminSettings.character_avatar_height:Character sheet avatar height`,

  allow_custom_user_smiles: $localize`:@@adminSettings.allow_custom_user_smiles:Allow users to upload their own smiles`,
  resize_custom_user_smiles: $localize`:@@adminSettings.resize_custom_user_smiles:Resize uploaded user smiles`,
  custom_user_smile_size: $localize`:@@adminSettings.custom_user_smile_size:User smile size (px)`,

  auto_archiving_enabled: $localize`:@@adminSettings.auto_archiving_enabled:Enabled`,
  auto_archiving_days: $localize`:@@adminSettings.auto_archiving_days:Days until archiving`,
  auto_archiving_show_page_link: $localize`:@@adminSettings.auto_archiving_show_page_link:Show page link`,

  allow_guests_create_claims: $localize`:@@adminSettings.allow_guests_create_claims:Allow guests to create claims`,
  allow_users_create_claims: $localize`:@@adminSettings.allow_users_create_claims:Allow users to create claims`,
  allow_wanted_for_claims: $localize`:@@adminSettings.allow_wanted_for_claims:Allow wanted characters for claims`,
  allow_guests_create_factions: $localize`:@@adminSettings.allow_guests_create_factions:Allow guests to create factions`,
  allow_users_create_factions: $localize`:@@adminSettings.allow_users_create_factions:Allow users to create factions`,
  allow_add_faction: $localize`:@@adminSettings.allow_add_faction:Allow adding factions at character creation`,
  use_character_list_order: $localize`:@@adminSettings.use_character_list_order:Use character list order for factions`,

  use_rating_system: $localize`:@@adminSettings.use_rating_system:Enable rating system`,
  site_max_rating: $localize`:@@adminSettings.site_max_rating:Maximum site rating`,
  blur_content_starting_from_rate: $localize`:@@adminSettings.blur_content_starting_from_rate:Blur content starting from rating`,
  show_content_warnings: $localize`:@@adminSettings.show_content_warnings:Show content warnings`,

  use_image_uploading: $localize`:@@adminSettings.use_image_uploading:Enable image uploading`,
  image_hosting: $localize`:@@adminSettings.image_hosting:Image hosting`,
  imgbb_api_key: $localize`:@@adminSettings.imgbb_api_key:ImgBB API key`,
  use_image_proxy: $localize`:@@adminSettings.use_image_proxy:Use image proxy`,

  model_pool_source: $localize`:@@adminSettings.model_pool_source:Model pool source ("db" or "openrouter")`,
  openrouter_api_key: $localize`:@@adminSettings.openrouter_api_key:OpenRouter API key`,
  openrouter_use_free_only: $localize`:@@adminSettings.openrouter_use_free_only:Use free models only`,
};

@Component({
  selector: 'app-admin-settings',
  host: { class: 'pun-page' },
  imports: [FormsModule, NgTemplateOutlet, SaveButtonComponent],
  standalone: true,
  templateUrl: './admin-settings.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './admin-settings.component.css'
})
export class AdminSettingsComponent implements OnInit {
  private globalSettingsService = inject(GlobalSettingsService);
  private authService = inject(AuthService);
  private boardService = inject(BoardService);
  isSuperuser = this.authService.isSuperuser;

  settings = this.globalSettingsService.settings;
  settingLabels = SETTING_LABELS;

  groupSaveStates = GENERAL_SETTING_GROUPS.map(() => signal<SaveState>('idle'));
  imageUploadSaveState = signal<SaveState>('idle');
  superadminSaveState = signal<SaveState>('idle');

  get generalSettingGroups(): Array<{ legend: string; note: string | null; settings: Setting[]; saveState: ReturnType<typeof signal<SaveState>> }> {
    const all = this.settings();
    const imageUploadingOff = this.boardService.board().use_image_uploading !== 'y';
    return GENERAL_SETTING_GROUPS
      .map((group, i) => ({
        legend: group.legend,
        note: group.requiresImageUploading && imageUploadingOff
          ? $localize`:@@adminSettings.requiresImageUploading:Requires image uploading to be enabled.`
          : null,
        saveState: this.groupSaveStates[i],
        settings: group.names
          .map(name => all.find(s => s.setting_name === name))
          .filter((s): s is Setting => s != null),
      }))
      .filter(g => g.settings.length > 0);
  }

  get superadminSettings(): Setting[] {
    return this.settings()
      .filter(s => SUPERADMIN_SETTING_NAMES.includes(s.setting_name))
      .sort((a, b) => SUPERADMIN_SETTING_NAMES.indexOf(a.setting_name) - SUPERADMIN_SETTING_NAMES.indexOf(b.setting_name));
  }

  get imageUploadSettings(): Setting[] {
    const order = [...IMAGE_UPLOAD_SETTING_NAMES];
    return this.settings()
      .filter(s => IMAGE_UPLOAD_SETTING_NAMES.has(s.setting_name))
      .map(s => s.setting_name === 'image_hosting' ? { ...s, setting_value: 'imgbb' } : s)
      .sort((a, b) => order.indexOf(a.setting_name) - order.indexOf(b.setting_name));
  }

  isToggle(setting: Setting): boolean {
    return TOGGLE_SETTING_NAMES.has(setting.setting_name);
  }

  isOn(setting: Setting): boolean {
    return setting.setting_value === 'y';
  }

  setToggle(setting: Setting, on: boolean) {
    setting.setting_value = on ? 'y' : 'n';
  }

  ngOnInit() {
    this.globalSettingsService.loadSettings();
  }

  saveGroup(settings: Setting[], saveState: ReturnType<typeof signal<SaveState>>) {
    saveState.set('loading');
    this.globalSettingsService.updateSettings(settings).subscribe({
      next: () => this.flash(saveState, 'success'),
      error: (err) => {
        console.error('Failed to save settings', err);
        this.flash(saveState, 'error');
      }
    });
  }

  saveSuperadmin() {
    this.superadminSaveState.set('loading');
    this.globalSettingsService.updateSettings(this.superadminSettings).subscribe({
      next: () => this.flash(this.superadminSaveState, 'success'),
      error: (err) => {
        console.error('Failed to save superadmin settings', err);
        this.flash(this.superadminSaveState, 'error');
      }
    });
  }

  saveImageUpload() {
    this.imageUploadSaveState.set('loading');
    this.globalSettingsService.updateSettings(this.imageUploadSettings).subscribe({
      next: () => {
        this.flash(this.imageUploadSaveState, 'success');
        // Board info carries use_image_uploading, which the user smiles group note reads.
        this.boardService.loadBoard();
      },
      error: (err) => {
        console.error('Failed to save image upload settings', err);
        this.flash(this.imageUploadSaveState, 'error');
      }
    });
  }

  private flash(state: ReturnType<typeof signal<SaveState>>, value: 'success' | 'error') {
    state.set(value);
    setTimeout(() => state.set('idle'), 3000);
  }
}
