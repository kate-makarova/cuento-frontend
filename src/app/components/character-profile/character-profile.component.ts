import { Component, EventEmitter, inject, Input, OnChanges, OnInit, Output, SimpleChanges, effect, input, ChangeDetectionStrategy } from '@angular/core';
import { Post } from '../../models/Post';
import { ShortTextFieldDisplayComponent } from '../short-text-field-display/short-text-field-display.component';
import { LongTextFieldDisplayComponent } from '../long-text-field-display/long-text-field-display.component';
import { CharacterProfile, CustomFieldsData, CustomFieldValue } from '../../models/Character';
import { Faction } from '../../models/Faction';
import { FormsModule } from '@angular/forms';
import { CharacterService } from '../../services/character.service';
import { AuthService } from '../../services/auth.service';
import { FeatureService } from '../../services/feature.service';
import { CurrencyService } from '../../services/currency.service';
import { NumberFieldDisplayComponent } from '../number-field-display/number-field-display.component';
import { ImageFieldDisplayComponent } from '../image-field-display/image-field-display.component';
import { CroppedImageFieldDisplayComponent } from '../cropped-image-field-display/cropped-image-field-display.component';

@Component({
  selector: 'app-character-profile',
  imports: [ ShortTextFieldDisplayComponent, LongTextFieldDisplayComponent, NumberFieldDisplayComponent, ImageFieldDisplayComponent, CroppedImageFieldDisplayComponent, FormsModule],
  templateUrl: './character-profile.component.html',
  styleUrl: './character-profile.component.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
})
export class CharacterProfileComponent implements OnInit, OnChanges {
  private characterService = inject(CharacterService);
  public authService = inject(AuthService);
  protected featureService = inject(FeatureService);
  protected currencyService = inject(CurrencyService);

  @Input() post?: Post;
  @Input() accountName: string = '';
  @Input() loadProfiles: boolean = true;
  showAccount = input<boolean>(true);
  @Input() compact: boolean = false;
  @Input() initialCharacterId: number | null | undefined = undefined;
  /** Unsaved profile from the edit page preview; shown instead of a post's profile. */
  @Input() previewProfile?: CharacterProfile;
  @Output() characterSelected = new EventEmitter<number | null>();
  @Output() guestNameChanged = new EventEmitter<string>();
  @Output() authorClicked = new EventEmitter<string>();

  characters = this.characterService.userCharacterProfiles;
  selectedCharacterId: number | 'account' | null = 'account';

  displayName: string = '';
  displayAvatar: string = '';
  isCharacter: boolean = false;
  customFields: any[] = [];
  factions: Faction[] = [];

  guestName: string = 'Guest';

  private initialSelectionApplied = false;

  constructor() {
    effect(() => {
      const chars = this.characters();
      const showAcc = this.showAccount();
      if (!this.post && !showAcc && chars.length > 0 && this.selectedCharacterId === 'account') {
        // Episode: account is hidden, auto-select the first available character
        this.selectedCharacterId = chars[0].id;
        this.onSelect();
        return;
      }
      // General topic: restore saved character selection once characters have loaded
      if (!this.post && !this.initialSelectionApplied && this.initialCharacterId != null && chars.length > 0) {
        this.initialSelectionApplied = true;
        const found = chars.find(c => c.id === this.initialCharacterId);
        if (found) {
          this.selectedCharacterId = found.id;
          this.onSelect();
        }
      }
    });
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['previewProfile'] && this.previewProfile) {
      this.showProfile(this.previewProfile);
    }
  }

  ngOnInit() {
    if (this.post) {
      this.initFromPost();
    } else if (this.previewProfile) {
      // Rendered by ngOnChanges.
    } else {
      if (this.loadProfiles && this.authService.isAuthenticated()) {
        this.characterService.loadUserCharacterProfiles();
      }
      this.initForForm();
    }
  }


  private initFromPost() {
    if (this.post!.use_character_profile && this.post!.character_profile !== null) {
      this.showProfile(this.post!.character_profile);
    } else {
      this.isCharacter = false;
      this.displayName = this.post!.user_profile?.user_name ?? '';
      this.displayAvatar = this.post!.user_profile?.avatar ?? '';
    }
  }

  private showProfile(profile: CharacterProfile) {
    this.isCharacter = true;
    this.displayName = profile.is_mask && profile.mask_name ? '🎭 ' + profile.mask_name : profile.character_name;
    this.displayAvatar = profile.avatar;
    this.factions = profile.factions ?? [];
    this.customFields = this.processCustomFields(profile.custom_fields);
  }

  private initForForm() {
    if (this.showAccount() || !this.authService.isAuthenticated()) {
      this.isCharacter = false;
      this.displayName = this.authService.isAuthenticated() ? this.accountName : this.guestName;
      this.displayAvatar = this.authService.currentUser()?.avatar ?? '';
      this.selectedCharacterId = 'account';
      // Defer emit: firing during ngOnInit (which runs inside Angular's CD cycle) would
      // mutate parent state and trigger NG0100. A resolved promise fires after CD completes.
      // Guard: the constructor effect may have already selected a character by the time
      // this microtask fires (e.g. restoring savedTopicCharacter); only emit null if the
      // selection is still 'account'.
      Promise.resolve().then(() => {
        if (this.selectedCharacterId === 'account') this.characterSelected.emit(null);
      });
    } else {
      const chars = this.characters();
      if (chars.length > 0) {
        const char = chars[0];
        this.selectedCharacterId = char.id;
        this.isCharacter = true;
        this.displayName = char.is_mask && char.mask_name ? char.mask_name : char.character_name;
        this.displayAvatar = char.avatar;
        this.customFields = this.processCustomFields(char.custom_fields);
        Promise.resolve().then(() => {
          if (this.selectedCharacterId === char.id) this.characterSelected.emit(char.id);
        });
      }
    }
  }

  selectCharacterById(id: number | null) {
    if (id === null && !this.showAccount()) {
      // Account is hidden; null means "no draft character" — keep current or use first available
      if (this.selectedCharacterId !== 'account') return;
      const chars = this.characters();
      if (chars.length > 0) this.selectedCharacterId = chars[0].id;
      else return;
    } else {
      this.selectedCharacterId = id ?? 'account';
    }
    this.onSelect();
  }

  onSelect() {
    if (this.selectedCharacterId === 'account') {
      this.isCharacter = false;
      this.displayName = this.authService.isAuthenticated() ? this.accountName : this.guestName;
      this.displayAvatar = this.authService.currentUser()?.avatar ?? '';
      this.customFields = [];
      this.characterSelected.emit(null);
    } else {
      const searchId = Number(this.selectedCharacterId);
      const char = this.characters().find(c => c.id === searchId);
      if (char) {
        this.isCharacter = true;
        this.displayName = char.is_mask && char.mask_name ? char.mask_name : char.character_name;
        this.displayAvatar = char.avatar;
        this.customFields = this.processCustomFields(char.custom_fields);
        this.characterSelected.emit(char.id);
      }
    }
  }

  onGuestNameChange() {
    this.displayName = this.guestName;
    this.guestNameChanged.emit(this.guestName);
  }

  private processCustomFields(data: CustomFieldsData): any[] {
    if (!data || !data.field_config) return [];

    return data.field_config.map(config => {
      const customField: CustomFieldValue | undefined = data.custom_fields ? data.custom_fields[config.machine_field_name] : undefined;
      let fieldValue: any = '';

      if (customField) {
        fieldValue = config.content_field_type === 'long_text' ? customField.content_html : customField.content;
      }

      return {
        fieldMachineName: config.machine_field_name,
        fieldName: config.human_field_name,
        fieldValue: fieldValue ?? '',
        error: customField?.bbcode_error?.message ?? null,
        type: config.content_field_type,
        showFieldName: true,
        order: config.order
      };
    }).sort((a, b) => a.order - b.order);
  }
}
