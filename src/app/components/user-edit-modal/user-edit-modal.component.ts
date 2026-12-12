import { Component, DestroyRef, ElementRef, OnInit, ViewChild, inject, input, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { UserService } from '../../services/user.service';
import { ImageService } from '../../services/image.service';
import { BoardService } from '../../services/board.service';
import { UserDataUpdate } from '../../models/User';
import { CroppedImageFieldComponent } from '../cropped-image-field/cropped-image-field.component';
import { BbToolbarComponent } from '../bb-toolbar/bb-toolbar.component';

export interface EditableUserData {
  username: string;
  avatar: string;
  signature: string | null;
}

/** Returns only the fields that changed. The username is trimmed; an empty signature means none. */
export function buildUserDataUpdate(original: EditableUserData, current: EditableUserData): UserDataUpdate {
  const update: UserDataUpdate = {};
  const username = current.username.trim();
  if (username !== original.username) update.username = username;
  if (current.avatar !== original.avatar) update.avatar = current.avatar;
  const signature = current.signature || null;
  if (signature !== (original.signature || null)) update.signature = signature;
  return update;
}

/** Edits another user's username, avatar and signature (edit_others_user_data). */
@Component({
  selector: 'app-user-edit-modal',
  imports: [FormsModule, CroppedImageFieldComponent, BbToolbarComponent],
  templateUrl: './user-edit-modal.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
})
export class UserEditModalComponent implements OnInit {
  private userService = inject(UserService);
  private imageService = inject(ImageService);
  private boardService = inject(BoardService);
  private destroyRef = inject(DestroyRef);

  userId = input.required<number>();
  saved = output<UserDataUpdate>();
  closed = output<void>();

  @ViewChild('editForm') editForm?: ElementRef<HTMLFormElement>;

  original = signal<EditableUserData | null>(null);
  loadFailed = signal(false);
  username = signal('');
  signature = signal('');
  saving = signal(false);
  error = signal<string | null>(null);

  readonly avatarUploadFn = (file: File) => this.imageService.uploadOtherUserAvatar(this.userId(), file);
  get avatarWidth(): number { return this.boardService.board().user_avatar_width ?? 100; }
  get avatarHeight(): number { return this.boardService.board().user_avatar_height ?? 100; }
  get avatarLess(): boolean { return this.boardService.board().user_avatar_less === 'y'; }

  ngOnInit() {
    this.userService.loadUserProfile(this.userId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: profile => {
        this.original.set({ username: profile.username, avatar: profile.avatar ?? '', signature: profile.signature ?? null });
        this.username.set(profile.username);
        this.signature.set(profile.signature ?? '');
      },
      error: err => {
        console.error('Failed to load user', err);
        this.loadFailed.set(true);
      },
    });
  }

  submit(event: Event) {
    event.preventDefault();
    const original = this.original();
    if (!original || !this.editForm) return;
    const avatar = (new FormData(this.editForm.nativeElement).get('avatar') as string | null) ?? '';
    const update = buildUserDataUpdate(original, { username: this.username(), avatar, signature: this.signature() });
    if (Object.keys(update).length === 0) {
      this.closed.emit();
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.userService.updateUserData(this.userId(), update).subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.emit(update);
      },
      error: err => {
        console.error('Failed to update user', err);
        this.saving.set(false);
        this.error.set(err?.error?.error ?? $localize`:@@userEditModal.saveFailed:The changes could not be saved.`);
      },
    });
  }
}
