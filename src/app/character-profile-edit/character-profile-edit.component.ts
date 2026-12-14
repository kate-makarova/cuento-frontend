import { Component, computed, ElementRef, inject, OnInit, effect, Input, booleanAttribute, signal, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, catchError, debounce, of, switchMap, timer } from 'rxjs';
import { CharacterService } from '../services/character.service';
import { MaskService } from '../services/mask.service';
import { AuthService } from '../services/auth.service';
import { FieldInputComponent } from '../components/field-input/field-input.component';
import { CroppedImageFieldComponent } from '../components/cropped-image-field/cropped-image-field.component';
import { BbToolbarComponent } from '../components/bb-toolbar/bb-toolbar.component';
import { FormsModule } from '@angular/forms';
import { BoardService } from '../services/board.service';
import { ImageService } from '../services/image.service';
import { CharacterProfile, CharacterProfilePreviewRequest } from '../models/Character';
import { CharacterProfileComponent } from '../components/character-profile/character-profile.component';
import { SafeHtmlPipe } from '../pipes/safe-html.pipe';
import { PROFILE_FORBIDDEN_BB_TAGS } from '../utils/profile-bbcode';
import { EntityAccessComponent } from '../components/entity-access/entity-access.component';
import { UnsavedChangesModalComponent } from '../components/unsaved-changes-modal/unsaved-changes-modal.component';
import { ConfirmsLeave, LeaveConfirmation } from '../guards/unsaved-changes.guard';

/** How long the preview waits after the user stops typing. */
export const PREVIEW_DELAY_MS = 3000;

@Component({
  selector: 'app-character-profile-edit',
  host: { class: 'pun-page' },
  imports: [FieldInputComponent, CroppedImageFieldComponent, FormsModule, BbToolbarComponent, CharacterProfileComponent, SafeHtmlPipe, UnsavedChangesModalComponent, EntityAccessComponent],
  templateUrl: './character-profile-edit.component.html',
  styleUrl: './character-profile-edit.component.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true
})
export class CharacterProfileEditComponent implements OnInit, ConfirmsLeave {
  @ViewChild('signatureField') signatureField!: ElementRef<HTMLTextAreaElement>;
  @ViewChild('profileForm') profileForm!: ElementRef<HTMLFormElement>;
  private characterService = inject(CharacterService);
  private boardService = inject(BoardService);
  private maskService = inject(MaskService);
  private authService = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  @Input({ transform: booleanAttribute }) is_mask: boolean = false;

  template = this.characterService.characterProfileTemplate;
  templateBlocks = this.characterService.characterProfileTemplateBlocks;
  templateBlockSettings = this.characterService.characterProfileTemplateBlockSettings;
  selectedBlocks = signal<Record<string, string>>({});

  visibleFields = computed(() => {
    const template = this.template();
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

  // Local signal to hold the data, whether it comes from character profile or mask
  currentProfileData = signal<CharacterProfile | null>(null);

  /** The loaded profile or mask when the viewer may manage access to it. */
  readonly accessEntity = computed(() => {
    const profile = this.currentProfileData();
    if (!profile?.can_manage_access) return null;
    return { type: profile.is_mask ? 'mask' : 'character_profile', id: profile.id };
  });

  characterId: number = 0;
  characterName = signal<string>('');
  characterAvatar = signal<string>('');
  characterSignature = signal<string>('');
  isNewMask: boolean = false;
  saveState = signal<'idle' | 'loading' | 'success' | 'error'>('idle');
  saveError = signal<string | null>(null);

  readonly forbiddenBbTags = PROFILE_FORBIDDEN_BB_TAGS;
  previewOpen = signal(false);
  preview = signal<CharacterProfile | null>(null);
  previewFailed = signal(false);
  // True from a keystroke until the preview that includes it arrives.
  previewPending = signal(false);
  // 'now' skips the typing delay (panel opened, block toggled).
  private previewRequests = new Subject<'now' | 'typing'>();

  readonly leave = new LeaveConfirmation(() => this.hasUnsavedChanges());
  /** What the form held when the user first touched it or last saved; null until then. */
  private baseline: string | null = null;

  constructor() {
    this.previewRequests.pipe(
      debounce(kind => timer(kind === 'now' ? 0 : PREVIEW_DELAY_MS)),
      switchMap(() => this.characterService.previewCharacterProfile(this.buildPreviewRequest()).pipe(
        catchError(err => {
          console.error('Failed to load profile preview', err);
          return of(null);
        })
      )),
      takeUntilDestroyed(),
    ).subscribe(profile => {
      this.previewPending.set(false);
      this.previewFailed.set(profile === null);
      if (profile) this.preview.set(profile);
    });

    // Sync from character service if we are dealing with a character profile
    effect(() => {
      if (!this.is_mask && !this.isNewMask) {
        this.currentProfileData.set(this.characterService.characterProfile());
      }
    });

    // Update form fields when profile data changes
    effect(() => {
      if (!this.isNewMask) {
        const p = this.currentProfileData();
        if (p) {
          // If it's a mask, it might have mask_name. If it's a character, character_name.
          this.characterName.set(p.character_name || (p as any).mask_name || '');
          this.characterAvatar.set(p.avatar);
          this.characterSignature.set(p.signature || '');
        }
      }
    }, { allowSignalWrites: true });

    effect(() => {
      const toggles = this.templateBlockSettings();
      if (toggles.length === 0) return;
      const existing = this.currentProfileData()?.custom_fields?.block_settings ?? {};
      const init: Record<string, string> = {};
      for (const toggle of toggles) {
        init[toggle.machine_name] = existing[toggle.machine_name] ?? toggle.children[0];
      }
      this.selectedBlocks.set(init);
    }, { allowSignalWrites: true });
  }

  ngOnInit() {
    this.characterService.loadCharacterProfileTemplate();

    this.route.params.subscribe(params => {
      if (params['id']) {
        if (params['id'] === 'new' || params['id'] === '0') {
          this.isNewMask = true;
          this.characterId = 0;
          this.characterName.set('');
          this.characterAvatar.set('');
          this.currentProfileData.set(null);
        } else {
          this.isNewMask = false;
          this.characterId = +params['id'];

          if (this.is_mask) {
            this.maskService.getMask(this.characterId).subscribe({
              next: (data) => this.currentProfileData.set(data),
              error: (err: any) => console.error('Failed to load mask', err)
            });
          } else {
            this.characterService.loadCharacterProfile(this.characterId);
          }
        }
      }
    });
  }

  onBlockToggle(toggleName: string, blockId: string) {
    this.selectedBlocks.update(s => ({ ...s, [toggleName]: blockId }));
    // 'now' still fires on a timer, after the toggled fields have rendered.
    if (this.previewOpen()) this.previewRequests.next('now');
  }

  togglePreview() {
    this.previewOpen.update(open => !open);
    if (this.previewOpen()) this.previewRequests.next('now');
  }

  onFormInput() {
    if (!this.previewOpen()) return;
    this.previewPending.set(true);
    this.previewRequests.next('typing');
  }

  /**
   * Records the form's content the first time the user focuses or presses inside it,
   * when the template, custom fields and loaded profile have all rendered.
   */
  captureBaseline() {
    this.baseline ??= this.snapshot();
  }

  hasUnsavedChanges(): boolean {
    return this.baseline !== null && this.snapshot() !== this.baseline;
  }

  confirmLeave(): Promise<boolean> {
    return this.leave.confirm();
  }

  private snapshot(): string {
    return JSON.stringify({ ...this.buildPreviewRequest(), block_settings: this.collectBlockSettings() });
  }

  private onSaved() {
    this.baseline = this.snapshot();
    this.saveState.set('success');
    setTimeout(() => this.saveState.set('idle'), 3000);
  }

  private buildPreviewRequest(): CharacterProfilePreviewRequest {
    const formData = new FormData(this.profileForm.nativeElement);
    return {
      character_id: this.is_mask ? null : this.characterId,
      mask_name: this.is_mask ? this.characterName() : null,
      avatar: formData.get('avatar') as string | null,
      signature: this.signatureField.nativeElement.value,
      custom_fields: this.collectCustomFields(formData),
    };
  }

  // Reads the template's fields from the form; fields of hidden blocks are not rendered and are skipped.
  private collectCustomFields(formData: FormData): Record<string, { content: any }> {
    const customFields: Record<string, { content: any }> = {};
    this.template().forEach(field => {
      let value: any = formData.get(field.machine_field_name);
      if (value !== null) {
        if (field.content_field_type === 'number') {
          value = parseInt(value, 10);
        } else if (field.content_field_type === 'free_format_date') {
          try { value = JSON.parse(value); } catch { value = null; }
        }
        customFields[field.machine_field_name] = { content: value };
      }
    });
    return customFields;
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

  onSubmit(event: Event) {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const formData = new FormData(form);
    const customFields = this.collectCustomFields(formData);

    const avatar = formData.get('avatar') as string;

    const blockSettings = this.collectBlockSettings();

    if (this.is_mask) {
      // Logic for Masks
      const payload: any = {
        mask_name: this.characterName(),
        avatar,
        custom_fields: customFields,
        signature: this.signatureField.nativeElement.value,
        block_settings: blockSettings
      };

      this.saveState.set('loading');
      this.saveError.set(null);
      if (this.isNewMask) {
        this.maskService.createMask(payload).subscribe({
          next: () => {
            this.leave.allowNextLeave();
            const currentUser = this.authService.currentUser();
            if (currentUser) {
              this.router.navigate(['/profile', currentUser.id]);
            } else {
               this.router.navigate(['/']);
            }
          },
          error: (err: any) => this.onSaveError('Failed to create mask', err)
        });
      } else {
        this.maskService.updateMask(this.characterId, payload).subscribe({
          next: () => this.onSaved(),
          error: (err: any) => this.onSaveError('Failed to update mask', err)
        });
      }
    } else {
      // Logic for Character Profiles (only update)
      const updatePayload = {
        avatar,
        custom_fields: customFields,
        signature: this.signatureField.nativeElement.value,
        block_settings: blockSettings
      };

      this.saveState.set('loading');
      this.saveError.set(null);
      this.characterService.updateCharacterProfile(this.characterId, updatePayload).subscribe({
        next: () => this.onSaved(),
        error: (err: any) => this.onSaveError('Failed to update character profile', err)
      });
    }
  }

  // Keeps the backend's message (e.g. a forbidden BBCode tag) visible until the next save.
  private onSaveError(context: string, err: any) {
    console.error(context, err);
    this.saveError.set(err?.error?.error ?? null);
    this.saveState.set('error');
    setTimeout(() => this.saveState.set('idle'), 3000);
  }

  private imageService = inject(ImageService);

  get characterProfileAvatarUploadFn() {
    if (this.isNewMask) return null;
    return this.is_mask
      ? (file: File) => this.imageService.uploadMaskAvatar(this.characterId, file)
      : (file: File) => this.imageService.uploadCharacterProfileAvatar(this.characterId, file);
  }

  get avatarWidth(): number { return this.boardService.board().user_avatar_width ?? 100; }
  get avatarHeight(): number { return this.boardService.board().user_avatar_height ?? 100; }

  getFieldValue(machineName: string): any {
    if (this.isNewMask) return null;
    const p = this.currentProfileData();
    if (!p || !p.custom_fields || !p.custom_fields.custom_fields) return null;
    const field = p.custom_fields.custom_fields[machineName];
    return field ? (field.data ?? field.content) : null;
  }
}
