import { Component, inject, OnInit, OnDestroy, Input, Output, EventEmitter, signal, computed, ViewChild, ElementRef, effect, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CharacterService } from '../services/character.service';
import { CharacterActivationService } from '../services/character-activation.service';
import { TopicService } from '../services/topic.service';
import { AuthService } from '../services/auth.service';
import { FieldInputComponent } from '../components/field-input/field-input.component';
import { FactionPathsComponent } from '../components/faction-paths/faction-paths.component';
import { CroppedImageFieldComponent } from '../components/cropped-image-field/cropped-image-field.component';
import { CreateCharacterRequest, Character } from '../models/Character';
import { ClaimAutocompleteItem, ClaimRecord } from '../models/CharacterClaim';
import { Topic, TopicType, TopicStatus } from '../models/Topic';
import { Faction } from '../models/Faction';
import { FormsModule } from '@angular/forms';
import { BoardService } from '../services/board.service';
import { ImageService } from '../services/image.service';
import { PreviewService } from '../services/preview.service';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { EntityDraftService } from '../services/entity-draft.service';
import { WantedCharacterService } from '../services/wanted-character.service';

@Component({
  selector: 'app-character-create',
  host: { class: 'pun-page' },
  imports: [FieldInputComponent, FactionPathsComponent, FormsModule, CroppedImageFieldComponent],
  templateUrl: './character-create.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
})
export class CharacterCreateComponent implements OnInit, OnDestroy {
  characterService = inject(CharacterService);
  private activation = inject(CharacterActivationService);
  private boardService = inject(BoardService);
  private imageService = inject(ImageService);
  private entityDraftService = inject(EntityDraftService);
  private wantedCharacterService = inject(WantedCharacterService);

  @ViewChild('formEl') formEl?: ElementRef<HTMLFormElement>;

  readonly characterAvatarUploadFn = (file: File) => {
    const id = this.initialData?.id;
    return id
      ? this.imageService.uploadCharacterAvatar(id, file)
      : this.imageService.upload(file);
  };
  topicService = inject(TopicService);
  authService = inject(AuthService);
  previewService = inject(PreviewService);
  router = inject(Router);
  route = inject(ActivatedRoute);
  characterTemplate = this.characterService.characterTemplate;
  templateBlocks = this.characterService.characterTemplateBlocks;
  templateBlockSettings = this.characterService.characterTemplateBlockSettings;

  selectedBlocks = signal<Record<string, string>>({});

  visibleFields = computed(() => {
    const template = this.characterTemplate();
    const blocks = this.templateBlocks();
    const toggles = this.templateBlockSettings();
    if (toggles.length === 0) return template;
    const hidden = new Set<string>();
    for (const toggle of toggles) {
      const selected = this.selectedBlocks()[toggle.machine_name] ?? toggle.children[0];
      for (const childId of toggle.children) {
        if (childId !== selected) {
          const block = blocks.find(b => b.id === childId);
          if (block) block.fields.forEach(f => hidden.add(f));
        }
      }
    }
    return template.filter(f => !hidden.has(f.machine_field_name));
  });

  @Input() initialData: Character | null = null;
  @Output() formSubmit = new EventEmitter<any>();
  @Output() cancel = new EventEmitter<void>();
  /** Shown in edit mode only: lets the parent delete the topic being edited. */
  @Input() canDelete = false;
  @Output() deleteTopic = new EventEmitter<void>();

  subforumId: number = 0;
  factionPaths: Faction[][] = [[]]; // Start with one empty path

  characterName = signal<string>('');
  characterAvatar = signal<string>('');

  statusActive = signal(false);
  isPending = false;

  draftId = signal<number | null>(null);
  hasDraft = signal(false);
  autosaveStatus = signal<'idle' | 'saving' | 'saved'>('idle');
  private autosaveSubject = new Subject<void>();
  private autosaveSub?: Subscription;
  showConfirmModal = signal(false);

  claimType = signal<'no' | 'wanted' | 'direct'>('no');
  claimQuery = signal('');
  claimSuggestions = this.characterService.claimAutocomplete;
  selectedClaimItem = signal<ClaimAutocompleteItem | null>(null);
  showClaimBlockedModal = signal(false);
  claimBlockLocked = signal(false);
  showClaimUnlockModal = signal(false);

  /** True when editing an existing (non-pending) character */
  isEditMode = signal(false);
  /** True when the initial data already has a claim attached */
  hasExistingClaim = signal(false);

  isOwnClaim = computed(() => {
    const item = this.selectedClaimItem();
    const userId = this.authService.currentUser()?.id;
    return !!(item?.is_claimed && item.user_id !== null && item.user_id === userId);
  });

  isClaimBlocked = computed(() => {
    const item = this.selectedClaimItem();
    const userId = this.authService.currentUser()?.id;
    return !!(item?.is_claimed && item.user_id !== null && item.user_id !== userId);
  });

  pendingClaims = signal<ClaimAutocompleteItem[]>([]);
  showPendingClaimModal = signal(false);
  initialFactions = signal<Faction[]>([]);
  draftCustomFields = signal<Record<string, any>>({});

  private claimSearchTerms = new Subject<string>();
  private claimSubscription?: Subscription;

  requestUnlockClaimBlock() {
    this.showClaimUnlockModal.set(true);
  }

  confirmUnlockClaimBlock() {
    this.claimBlockLocked.set(false);
    this.showClaimUnlockModal.set(false);
  }

  cancelUnlockClaimBlock() {
    this.showClaimUnlockModal.set(false);
  }

  confirmPendingClaim(item: ClaimAutocompleteItem) {
    this.claimType.set('wanted');
    this.selectedClaimItem.set(item);
    this.claimQuery.set(item.name);
    this.characterName.set(item.name);
    this.showPendingClaimModal.set(false);
    this.wantedCharacterService.get(item.id).subscribe({
      next: wc => {
        if (wc.factions && wc.factions.length > 0) {
          this.initialFactions.set(wc.factions);
        }
      },
      error: () => {}
    });
  }

  dismissPendingClaimModal() {
    this.showPendingClaimModal.set(false);
  }

  onClaimTypeChange(type: 'no' | 'wanted' | 'direct') {
    this.claimType.set(type);
    this.claimQuery.set('');
    this.selectedClaimItem.set(null);
    this.characterService.clearClaimAutocomplete();
  }

  onClaimQueryChange(value: string) {
    this.claimQuery.set(value);
    this.selectedClaimItem.set(null);
    this.claimSearchTerms.next(value);
  }

  selectClaimItem(item: ClaimAutocompleteItem) {
    this.selectedClaimItem.set(item);
    this.claimQuery.set(item.name);
    this.characterService.clearClaimAutocomplete();
    const userId = this.authService.currentUser()?.id;
    if (item.is_claimed && item.user_id !== null && item.user_id !== userId) {
      this.showClaimBlockedModal.set(true);
    }
  }

  dismissClaimBlockedModal() {
    this.showClaimBlockedModal.set(false);
  }

  constructor() {
    effect(() => {
      const toggles = this.templateBlockSettings();
      if (toggles.length === 0) return;
      const existing = this.initialData?.custom_fields?.block_settings ?? {};
      const init: Record<string, string> = {};
      for (const toggle of toggles) {
        init[toggle.machine_name] = existing[toggle.machine_name] ?? toggle.children[0];
      }
      this.selectedBlocks.set(init);
    }, { allowSignalWrites: true });
  }

  ngOnDestroy() {
    this.claimSubscription?.unsubscribe();
    this.autosaveSub?.unsubscribe();
  }

  ngOnInit() {
    this.claimSubscription = this.claimSearchTerms.pipe(
      debounceTime(300),
      distinctUntilChanged()
    ).subscribe(term => {
      if (this.claimType() === 'wanted') {
        this.characterService.loadWantedCharacterAutocomplete(term);
      } else if (this.claimType() === 'direct') {
        this.characterService.loadClaimAutocomplete(term);
      }
    });

    const previewState = this.previewService.state();
    if (previewState?.formType === 'character') {
      const p = previewState.formPayload;
      this.initialData = {
        name: p.name,
        avatar: p.avatar,
        factions: p.factions,
        custom_fields: { custom_fields: p.custom_fields }
      } as any;
      this.previewService.clear();
    }

    this.characterService.loadCharacterTemplate();

    this.route.queryParams.subscribe(params => {
      if (params['fid']) {
        this.subforumId = +params['fid'];
      }
    });

    if (this.initialData) {
      this.populateForm(this.initialData);
      this.statusActive.set(this.initialData.character_status === 0);
      this.isPending = this.initialData.character_status === 2;
      this.isEditMode.set(true);
      this.hasExistingClaim.set(!!this.initialData.claim_record);
      this.claimBlockLocked.set(true);
    } else {
      this.autosaveSub = this.autosaveSubject.pipe(debounceTime(3000)).subscribe(() => this.performAutosave());
      this.entityDraftService.loadLatest('character').subscribe({
        next: draft => { this.draftId.set(draft.id); this.hasDraft.set(true); },
        error: () => {}
      });
      this.wantedCharacterService.getMyActiveClaimRecords().subscribe({
        next: claims => {
          if (claims.length > 0) {
            this.pendingClaims.set(claims);
            this.showPendingClaimModal.set(true);
          }
        },
        error: () => {}
      });
    }
  }

  scheduleAutosave() {
    if (this.initialData) return;
    this.autosaveSubject.next();
  }

  private collectFormState(): any {
    const formData = this.formEl ? new FormData(this.formEl.nativeElement) : null;
    const customFields: Record<string, any> = {};
    if (formData) {
      for (const [key, value] of formData.entries()) {
        if (!['req_name', 'req_avatar'].includes(key)) customFields[key] = value;
      }
    }
    return {
      name: formData ? (formData.get('req_name') as string) : this.characterName(),
      avatar: formData ? (formData.get('req_avatar') as string) : this.characterAvatar(),
      factionPaths: this.factionPaths,
      claimType: this.claimType(),
      claimItem: this.selectedClaimItem(),
      customFields,
    };
  }

  private performAutosave() {
    this.autosaveStatus.set('saving');
    this.entityDraftService.save('character', this.collectFormState(), this.draftId()).subscribe({
      next: meta => {
        this.draftId.set(meta.id);
        this.autosaveStatus.set('saved');
        setTimeout(() => this.autosaveStatus.set('idle'), 3000);
      },
      error: () => this.autosaveStatus.set('idle'),
    });
  }

  restoreDraft() {
    this.entityDraftService.loadLatest('character').subscribe({
      next: draft => {
        const c = draft.content;
        if (c.name) this.characterName.set(c.name);
        if (c.avatar) this.characterAvatar.set(c.avatar);
        if (c.claimType) this.claimType.set(c.claimType);
        if (c.claimItem) { this.selectedClaimItem.set(c.claimItem); this.claimQuery.set(c.claimItem.name); }
        if (c.factionPaths?.length) this.initialFactions.set(c.factionPaths.flat());
        if (c.customFields) this.draftCustomFields.set(c.customFields);
        this.hasDraft.set(false);
      },
      error: () => {}
    });
  }

  dismissDraft() {
    const id = this.draftId();
    if (id) this.entityDraftService.delete(id).subscribe({ error: () => {} });
    this.hasDraft.set(false);
    this.draftId.set(null);
  }

  activate() {
    if (this.isPending || !this.initialData) return;
    this.activation.activate(this.initialData.id).subscribe({
      next: (res) => {
        this.statusActive.set(res.character_status === 0);
        this.topicService.updateTopicStatus(res.topic_status);
        this.topicService.updateCharacterStatus(res.character_status);
      },
      error: (err) => console.error('Failed to activate character', err)
    });
  }

  requestDeactivate() {
    this.showConfirmModal.set(true);
  }

  confirmDeactivate() {
    if (!this.initialData) return;
    this.characterService.deactivateCharacter(this.initialData.id).subscribe({
      next: (res) => {
        this.statusActive.set(res.character_status === 0);
        this.topicService.updateTopicStatus(res.topic_status);
        this.topicService.updateCharacterStatus(res.character_status);
        this.showConfirmModal.set(false);
      },
      error: (err) => console.error('Failed to deactivate character', err)
    });
  }

  cancelDeactivate() {
    this.showConfirmModal.set(false);
  }

  populateForm(data: Character) {
    this.characterName.set(data.name);
    this.characterAvatar.set(data.avatar || '');
  }

  onFactionsChanged(paths: Faction[][]) {
    this.factionPaths = paths;
  }

  onBlockToggle(toggleName: string, blockId: string) {
    this.selectedBlocks.update(s => ({ ...s, [toggleName]: blockId }));
  }

  getBlock(blockId: string) {
    return this.templateBlocks().find(b => b.id === blockId) ?? null;
  }

  collectBlockSettings(): Record<string, string> {
    const result: Record<string, string> = {};
    for (const toggle of this.templateBlockSettings()) {
      result[toggle.machine_name] = this.selectedBlocks()[toggle.machine_name] ?? toggle.children[0];
    }
    return result;
  }

  getFieldValue(machineName: string): any {
    if (this.initialData && this.initialData.custom_fields && this.initialData.custom_fields.custom_fields) {
      const field = this.initialData.custom_fields.custom_fields[machineName];
      return field ? (field.data ?? field.content) : null;
    }
    return this.draftCustomFields()[machineName] ?? null;
  }

  onSubmit(event: Event) {
    event.preventDefault();
    if (this.isClaimBlocked()) {
      this.showClaimBlockedModal.set(true);
      return;
    }
    const form = event.target as HTMLFormElement;
    const formData = new FormData(form);

    const customFields: { [key: string]: any } = {};
    this.characterTemplate().forEach(field => {
      let value: any = formData.get(field.machine_field_name);
      if (value !== null) {
        if (field.field_type === 'int') {
          const parsed = parseInt(value, 10);
          value = isNaN(parsed) ? null : parsed;
        } else if (field.content_field_type === 'free_format_date') {
          try { value = JSON.parse(value); } catch { value = null; }
        }
        customFields[field.machine_field_name] = {
          'content': value
        };
      }
    });

    // Flatten all selected factions
    const allSelectedFactions = this.factionPaths.flat();

    // Remove duplicates if any
    const uniqueFactions = Array.from(new Map(allSelectedFactions.map(f => [f.id, f])).values());

    const factions = uniqueFactions.map(f => ({
      id: f.id,
      name: f.name,
      parent_id: f.parent_id,
      level: f.level,
      description: f.description,
      icon: f.icon,
      show_on_profile: true,
      faction_status: 0,
      characters: []
    }));

    const request: any = {
      subforum_id: this.subforumId,
      name: formData.get('req_name') as string,
      avatar: formData.get('req_avatar') as string,
      custom_fields: customFields,
      factions: factions,
      block_settings: this.collectBlockSettings()
    };

    const claimItem = this.selectedClaimItem();
    if (claimItem && this.claimType() !== 'no') {
      request.claim_id = claimItem.id;
      request.claim_type = this.claimType() === 'wanted' ? 'wanted_character' : 'claim';
    } else if (this.isEditMode() && this.hasExistingClaim() && this.claimType() === 'no') {
      request.claim_id = -1;
    }

    const isPreview = ((event as SubmitEvent).submitter as HTMLInputElement | null)?.name === 'preview';

    if (isPreview) {
      this.characterService.previewCharacter(request).subscribe({
        next: (character: Character) => {
          this.previewService.set({
            formType: 'character',
            topic: {
              id: 0, name: character.name, subforum_id: 0,
              date_created: '', date_last_post: '', date_last_post_localized: null,
              author_user_id: 0, author_username: '',
              post_number: 0, last_post_author_user_id: null, last_post_author_username: null,
              type: TopicType.character, status: TopicStatus.active,
              episode: null, character
            } as Topic,
            posts: [],
            returnUrl: this.router.url,
            formPayload: request
          });
          this.router.navigate(['/preview']);
        },
        error: (err) => console.error('Preview failed', err)
      });
      return;
    }

    const deleteDraft = () => {
      const id = this.draftId();
      if (id) this.entityDraftService.delete(id).subscribe({ error: () => {} });
    };

    if (this.formSubmit.observed) {
      deleteDraft();
      this.formSubmit.emit(request);
    } else {
      this.characterService.createCharacter(request as CreateCharacterRequest).subscribe({
        next: (response: any) => {
          deleteDraft();
          if (response?.topic_id) {
            this.router.navigate(['/viewtopic', response.topic_id]);
          } else {
            this.router.navigate(['/viewforum', this.subforumId]);
          }
        },
        error: (err) => {
          console.error('Failed to create character', err);
        }
      });
    }
  }

  get avatarWidth(): number { return this.boardService.board().character_avatar_width ?? 100; }
  get avatarHeight(): number { return this.boardService.board().character_avatar_height ?? 100; }

  onCancel() {
    this.cancel.emit();
  }
}
