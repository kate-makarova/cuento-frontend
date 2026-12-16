import { Component, computed, inject, Input, Output, EventEmitter, signal, ChangeDetectionStrategy, DestroyRef, ElementRef, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';

import { FormsModule } from '@angular/forms';
import { CdkDrag, CdkDragDrop, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { ImageUploadComponent } from '../image-upload/image-upload.component';
import { GridBuilderComponent } from '../grid-builder/grid-builder.component';
import { TableBuilderComponent } from '../table-builder/table-builder.component';
import { AudioPick, AudioSourcePickerComponent } from '../audio-source-picker/audio-source-picker.component';
import { ApiService } from '../../services/api.service';
import { Smile, SmileCategoryWithSmiles } from '../../models/Smile';
import { SmileService } from '../../services/smile.service';
import { AuthService } from '../../services/auth.service';
import { BoardService } from '../../services/board.service';
import { WysiwygDocEditorComponent } from '../wysiwyg-editor/wysiwyg-doc-editor.component';

/** Mirrors the backend MaxUserSmileBytes limit so oversized files are rejected before uploading. */
const MAX_SMILE_BYTES = 512 * 1024;
/** The image host can take a moment to serve a fresh upload, so the new smile is probed this many times before being shown anyway. */
const SMILE_LOAD_ATTEMPTS = 10;
const SMILE_LOAD_RETRY_MS = 500;

@Component({
  selector: 'app-bb-toolbar',
  standalone: true,
  imports: [FormsModule, CdkDropList, CdkDrag, ImageUploadComponent, GridBuilderComponent, TableBuilderComponent, AudioSourcePickerComponent],
  templateUrl: './bb-toolbar.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './bb-toolbar.component.css',
})
export class BbToolbarComponent {
  private apiService = inject(ApiService);
  private authService = inject(AuthService);
  private boardService = inject(BoardService);
  private smileService = inject(SmileService);
  private destroyRef = inject(DestroyRef);

  @Input() textarea: HTMLTextAreaElement | null = null;
  @Input() editor: WysiwygDocEditorComponent | null = null;
  @Input() showSpoiler = true;
  @Input() showImageUpload = true;
  @Input() showVideo = true;
  @Input() showAudio = true;
  @Input() isGm = false;
  @Input() npcBlockActive = false;
  @Input() hidePanelActive = false;
  @Input() showProofread = false;
  /** Tags whose buttons are hidden, e.g. PROFILE_FORBIDDEN_BB_TAGS. */
  @Input() forbiddenTags: readonly string[] = [];
  @Output() npcBlockClick = new EventEmitter<void>();
  @Output() hiddenMessageClick = new EventEmitter<void>();

  activeArea: string | null = null;
  showSpoilerModal = false;
  hasUrlSelection = false;
  private spoilerSelStart = 0;
  private spoilerSelEnd = 0;
  private urlSelStart = 0;
  private urlSelEnd = 0;
  private videoInsertPos = 0;
  private audioInsertPos = 0;
  private tooltipSelStart = 0;
  private tooltipSelEnd = 0;
  /** Tooltip panel: the visible text (prefilled from the selection) and the tooltip text. */
  tooltipText = signal('');
  tooltipDescription = signal('');
  /** The panel edits the tooltip clicked in the WYSIWYG editor (tooltip text only) instead of inserting one. */
  editingTooltip = signal(false);

  proofreadLoading = signal(false);
  proofreadResult = signal<{ text: string; fixes: string[] } | null>(null);
  proofreadError = signal<string | null>(null);
  smileCategories = signal<SmileCategoryWithSmiles[]>([]);
  uploadedSmiles = signal<Smile[]>([]);
  readonly canUploadSmiles = computed(() => {
    const board = this.boardService.board();
    return this.authService.isAuthenticated() && board.use_image_uploading === 'y' && board.allow_custom_user_smiles === 'y';
  });
  /** Existing uploaded smiles stay usable after uploads are switched off, so the section shows while there are any. */
  readonly showUploadedSmiles = computed(() => this.canUploadSmiles() || this.uploadedSmiles().length > 0);
  /** Only members can save an order; guests see the default one. */
  readonly canArrangeSmiles = this.authService.isAuthenticated;
  /** While arranging, smiles are dragged into a new order instead of being inserted on click. */
  arrangingSmiles = signal(false);
  smileUploading = signal(false);
  smileError = signal<string | null>(null);
  private smilesLoaded = false;
  @ViewChild('smileFileInput') private smileFileInput?: ElementRef<HTMLInputElement>;

  fonts = ['Arial', 'Verdana', 'Georgia', 'Times New Roman', 'Courier New', 'Impact'];
  colors = ['black', 'white', 'red', 'blue', 'green', 'yellow', 'purple', 'gray', 'silver'];

  toggleArea(area: string) {
    this.activeArea = this.activeArea === area ? null : area;
    if (this.activeArea === 'url') {
      if (this.editor) {
        const sel = window.getSelection();
        this.hasUrlSelection = !!sel && !sel.isCollapsed;
      } else if (this.textarea) {
        this.urlSelStart = this.textarea.selectionStart;
        this.urlSelEnd = this.textarea.selectionEnd;
        this.hasUrlSelection = this.urlSelStart !== this.urlSelEnd;
      }
    }
    if (this.activeArea === 'video' && !this.editor && this.textarea) {
      this.videoInsertPos = this.textarea.selectionStart;
    }
    if (this.activeArea === 'audio' && !this.editor && this.textarea) {
      this.audioInsertPos = this.textarea.selectionStart;
    }
    if (this.activeArea === 'tooltip') {
      this.editingTooltip.set(false);
      this.prefillTooltip();
    }
    if (area === 'smile' && this.activeArea === 'smile' && !this.smilesLoaded) {
      this.smilesLoaded = true;
      this.smileService.load().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (tree) => {
          this.smileCategories.set(tree.categories);
          this.uploadedSmiles.set(tree.uploaded);
        },
        error: (err) => console.error('Failed to load smiles', err)
      });
    }
  }

  insertUrl(url: string, linkText: string) {
    if (!url) { this.activeArea = null; return; }
    if (this.editor) {
      this.editor.restoreSelection();
      if (linkText) {
        this.editor.insertHtmlAtCursor(`<a href="${url}">${linkText}</a>`);
      } else {
        this.editor.exec('createLink', url);
      }
      this.activeArea = null;
      return;
    }
    if (!this.textarea) return;
    const text = this.textarea.value;
    const selected = text.substring(this.urlSelStart, this.urlSelEnd);
    const label = linkText || selected || url;
    const tag = `[url=${url}]${label}[/url]`;
    this.setTextareaValue(this.textarea, text.substring(0, this.urlSelStart) + tag + text.substring(this.urlSelEnd));
    this.activeArea = null;
    this.textarea.focus();
    this.textarea.setSelectionRange(this.urlSelStart + tag.length, this.urlSelStart + tag.length);
  }

  private prefillTooltip() {
    if (this.editor) {
      this.tooltipText.set(window.getSelection()?.toString() ?? '');
      this.tooltipDescription.set('');
    } else if (this.textarea) {
      this.tooltipSelStart = this.textarea.selectionStart;
      this.tooltipSelEnd = this.textarea.selectionEnd;
      this.tooltipText.set(this.textarea.value.substring(this.tooltipSelStart, this.tooltipSelEnd));
      this.tooltipDescription.set('');
    }
  }

  /** Opens the panel to edit the tooltip clicked in the WYSIWYG editor. */
  editTooltip(description: string) {
    this.tooltipDescription.set(description);
    this.editingTooltip.set(true);
    this.activeArea = 'tooltip';
  }

  saveTooltip(description: string) {
    if (!description.trim()) return;
    this.editor?.updateTooltip(description);
    this.activeArea = null;
  }

  removeTooltip() {
    this.editor?.removeTooltip();
    this.activeArea = null;
  }

  /** Replaces the selection with a [tooltip]; does nothing until both texts are filled in. */
  insertTooltip(text: string, description: string) {
    if (!text.trim() || !description.trim()) return;
    if (this.editor) {
      this.editor.insertTooltip(text, description);
      this.activeArea = null;
      return;
    }
    if (!this.textarea) return;
    const value = this.textarea.value;
    const tag = `[tooltip][content]${text}[/content][description]${description}[/description][/tooltip]`;
    this.setTextareaValue(this.textarea, value.substring(0, this.tooltipSelStart) + tag + value.substring(this.tooltipSelEnd));
    this.activeArea = null;
    this.textarea.focus();
    this.textarea.setSelectionRange(this.tooltipSelStart + tag.length, this.tooltipSelStart + tag.length);
  }

  insertAudio({ sourceSite, url }: AudioPick) {
    if (!url) { this.activeArea = null; return; }
    const tag = sourceSite
      ? `[audio source_site=${sourceSite}]${url}[/audio]`
      : `[audio]${url}[/audio]`;
    if (this.editor) {
      this.editor.insertBbCodeBlocks(tag);
      this.activeArea = null;
      return;
    }
    if (!this.textarea) return;
    const text = this.textarea.value;
    this.setTextareaValue(this.textarea, text.substring(0, this.audioInsertPos) + tag + text.substring(this.audioInsertPos));
    this.activeArea = null;
    this.textarea.focus();
    this.textarea.setSelectionRange(this.audioInsertPos + tag.length, this.audioInsertPos + tag.length);
  }

  insertVideo(url: string) {
    if (!url) { this.activeArea = null; return; }
    if (this.editor) {
      this.editor.insertBbCodeBlocks(`[video]${url}[/video]`);
      this.activeArea = null;
      return;
    }
    if (!this.textarea) return;
    const text = this.textarea.value;
    const tag = `[video]${url}[/video]`;
    this.setTextareaValue(this.textarea, text.substring(0, this.videoInsertPos) + tag + text.substring(this.videoInsertPos));
    this.activeArea = null;
    this.textarea.focus();
    this.textarea.setSelectionRange(this.videoInsertPos + tag.length, this.videoInsertPos + tag.length);
  }

  isFormatActive(tag: string): boolean {
    return this.editor?.activeFormats().has(tag) ?? false;
  }

  private normalizedColorCache = new Map<string, string>();
  private normalizeColor(color: string): string {
    if (!this.normalizedColorCache.has(color)) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      this.normalizedColorCache.set(color, `rgb(${r}, ${g}, ${b})`);
    }
    return this.normalizedColorCache.get(color)!;
  }

  isColorActive(color: string): boolean {
    const active = this.editor?.activeColor();
    if (!active) return false;
    // Normalize both sides so named colors ('red') match stored rgb() values.
    return this.normalizeColor(color) === this.normalizeColor(active);
  }

  isSizeActive(size: number): boolean {
    return this.editor?.activeFontSize() === size;
  }

  isFontActive(font: string): boolean {
    const active = this.editor?.activeFontFamily();
    return !!active && active === font.toLowerCase();
  }

  getActiveColor(): string | null {
    return this.editor?.activeColor() ?? null;
  }

  getActiveSize(): number | null {
    return this.editor?.activeFontSize() ?? null;
  }

  getActiveFont(): string | null {
    return this.editor?.activeFontFamily() ?? null;
  }

  allows(tag: string): boolean {
    return !this.forbiddenTags.includes(tag);
  }

  // Fires 'input' so ngModel bindings and form listeners see toolbar edits.
  private setTextareaValue(textarea: HTMLTextAreaElement, value: string) {
    textarea.value = value;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }

  insertTag(tag: string) {
    if (this.editor) {
      this.insertTagWysiwyg(tag);
      return;
    }
    if (!this.textarea) return;

    const textarea = this.textarea;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;

    const tagBase = tag.split('=')[0];
    const openTag = tagBase === 'font' ? `[font="${tag.slice(5)}"]` : `[${tag}]`;
    const closeTag = `[/${tagBase}]`;

    const selectedText = text.substring(start, end);
    this.setTextareaValue(textarea, text.substring(0, start) + openTag + selectedText + closeTag + text.substring(end));

    textarea.focus();
    const newPos = start + openTag.length + selectedText.length;
    textarea.setSelectionRange(newPos, newPos);
  }

  private insertTagWysiwyg(tag: string) {
    const ed = this.editor!;
    switch (tag) {
      case 'b':      ed.exec('bold'); break;
      case 'i':      ed.exec('italic'); break;
      case 'u':      ed.exec('underline'); break;
      case 's':      ed.exec('strikeThrough'); break;
      case 'left':   ed.exec('justifyLeft'); break;
      case 'center': ed.exec('justifyCenter'); break;
      case 'right':  ed.exec('justifyRight'); break;
      case 'quote':
        if (this.isFormatActive('quote')) {
          ed.unwrapBlock('blockquote');
          ed.focus();
        } else {
          ed.insertBlockAtCursor('<blockquote><br></blockquote><div><br></div>', 'blockquote');
          ed.focus();
        }
        break;
      case 'code':
        if (this.isFormatActive('code')) {
          ed.unwrapBlock('.wysiwyg-code', 'pre');
          ed.focus();
        } else {
          ed.insertBlockAtCursor('<div class="wysiwyg-code"><pre><br></pre></div><div><br></div>', 'pre');
          ed.focus();
        }
        break;
      case 'spoiler':
        if (this.isFormatActive('spoiler')) {
          ed.unwrapBlock('.wysiwyg-spoiler', '.wysiwyg-spoiler-content');
          ed.focus();
        } else {
          ed.insertBlockAtCursor(
            '<div class="wysiwyg-spoiler" data-title="Spoiler"><div class="wysiwyg-spoiler-header">Spoiler</div><div class="wysiwyg-spoiler-content">&nbsp;</div></div><div><br></div>',
            '.wysiwyg-spoiler-content'
          );
          ed.focus();
        }
        break;
      case 'audio':
        ed.insertTextAtCursor(`[audio][/audio]`);
        break;
      default: {
        if (tag.startsWith('font=')) {
          const font = tag.slice(5);
          ed.exec('fontName', this.isFontActive(font) ? '' : font);
          break;
        }
        if (tag.startsWith('color=')) {
          const color = tag.slice(6);
          ed.exec('foreColor', this.isColorActive(color) ? '' : color);
          break;
        }
        if (tag.startsWith('size=')) {
          const sizePx = tag.slice(5);
          ed.exec('fontSize', this.isSizeActive(parseInt(sizePx)) ? '' : sizePx);
          break;
        }
        ed.insertTextAtCursor(`[${tag}][/${tag.split('=')[0]}]`);
      }
    }
  }

  openSpoilerModal() {
    if (this.editor) {
      this.insertTag('spoiler');
      return;
    }
    if (!this.textarea) return;
    this.spoilerSelStart = this.textarea.selectionStart;
    this.spoilerSelEnd = this.textarea.selectionEnd;
    this.showSpoilerModal = true;
  }

  insertSpoiler(title: string) {
    if (!this.textarea) return;
    const textarea = this.textarea;
    const text = textarea.value;
    const selectedText = text.substring(this.spoilerSelStart, this.spoilerSelEnd);
    const tag = `[spoiler=${title}]${selectedText}[/spoiler]`;
    this.setTextareaValue(textarea, text.substring(0, this.spoilerSelStart) + tag + text.substring(this.spoilerSelEnd));
    this.showSpoilerModal = false;
    textarea.focus();
    textarea.setSelectionRange(this.spoilerSelStart + tag.length, this.spoilerSelStart + tag.length);
  }

  insertGrid(bbCode: string) {
    if (this.editor) {
      this.editor.insertBbCodeBlocks(bbCode);
      this.activeArea = null;
      this.editor.focus();
      return;
    }
    if (!this.textarea) return;
    const textarea = this.textarea;
    const start = textarea.selectionStart;
    const text = textarea.value;
    this.setTextareaValue(textarea, text.substring(0, start) + bbCode + text.substring(start));
    this.activeArea = null;
    textarea.focus();
    textarea.setSelectionRange(start + bbCode.length, start + bbCode.length);
  }

  insertTable(bbCode: string) {
    if (this.editor) {
      this.editor.insertBbCodeBlocks(bbCode);
      this.activeArea = null;
      this.editor.focus();
      return;
    }
    if (!this.textarea) return;
    const textarea = this.textarea;
    const start = textarea.selectionStart;
    const text = textarea.value;
    this.setTextareaValue(textarea, text.substring(0, start) + bbCode + text.substring(start));
    this.activeArea = null;
    textarea.focus();
    textarea.setSelectionRange(start + bbCode.length, start + bbCode.length);
  }

  onInsertImage(event: { url: string; thumbnailUrl?: string }) {
    const { url, thumbnailUrl } = event;
    if (this.editor) {
      const html = thumbnailUrl
        ? `<a href="${url}"><img src="${thumbnailUrl}" style="max-width:100%"></a>`
        : `<img src="${url}" style="max-width:100%">`;
      this.editor.insertHtmlAtCursor(html);
      return;
    }
    if (!this.textarea) return;
    const textarea = this.textarea;
    const start = textarea.selectionStart;
    const text = textarea.value;
    const tag = thumbnailUrl
      ? `[url=${url}][img]${thumbnailUrl}[/img][/url]`
      : `[img]${url}[/img]`;
    this.setTextareaValue(textarea, text.substring(0, start) + tag + text.substring(start));
    textarea.focus();
    textarea.setSelectionRange(start + tag.length, start + tag.length);
  }

  proofread() {
    const content = this.editor ? this.editor.getValue() : (this.textarea?.value ?? '');
    if (!content.trim() || this.proofreadLoading()) return;
    this.proofreadResult.set(null);
    this.proofreadError.set(null);
    this.proofreadLoading.set(true);

    let streamingText = '';
    this.apiService.postStream('ai/proofread/stream', { text: content }).subscribe({
      next: (evt) => {
        const data = evt.data;
        if (data?.t !== undefined) {
          streamingText += data.t;
          this.proofreadResult.set({ text: streamingText, fixes: [] });
        } else if (data?.done) {
          this.proofreadResult.set(data.done);
          this.proofreadLoading.set(false);
        } else if (data?.error) {
          this.proofreadLoading.set(false);
          this.proofreadError.set(data.error);
          this.proofreadResult.set(null);
        }
      },
      error: (err) => {
        this.proofreadLoading.set(false);
        this.proofreadError.set(err?.message ?? $localize`:@@postform.proofreadFailed:Proofreading failed. Please try again.`);
      },
      complete: () => {
        this.proofreadLoading.set(false);
      },
    });
  }

  dismissProofreadError() {
    this.proofreadError.set(null);
  }

  acceptProofread() {
    const result = this.proofreadResult();
    if (!result) return;
    if (this.editor) {
      this.editor.setValue(result.text);
    } else if (this.textarea) {
      this.setTextareaValue(this.textarea, result.text);
    }
    this.proofreadResult.set(null);
  }

  dismissProofread() {
    this.proofreadResult.set(null);
  }

  insertSmile(url: string) {
    if (this.arrangingSmiles()) return;
    if (this.editor) {
      this.editor.insertHtmlAtCursor(`<img src="${url}" class="smile">`);
      this.activeArea = null;
      return;
    }
    if (!this.textarea) return;
    const textarea = this.textarea;
    const start = textarea.selectionStart;
    const text = textarea.value;
    const tag = `[img]${url}[/img]`;
    this.setTextareaValue(textarea, text.substring(0, start) + tag + text.substring(start));
    textarea.focus();
    textarea.setSelectionRange(start + tag.length, start + tag.length);
  }

  openSmileFilePicker() {
    this.smileFileInput?.nativeElement.click();
  }

  onSmileFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    // With resizing on the server shrinks the image first, so the size limit applies to the result.
    if (this.boardService.board().resize_custom_user_smiles !== 'y' && file.size > MAX_SMILE_BYTES) {
      this.smileError.set($localize`:@@postform.smileTooLarge:Smile image must be at most 512 KB.`);
      return;
    }
    this.smileError.set(null);
    this.smileUploading.set(true);
    this.smileService.upload(file).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (smile) => {
        this.whenImageLoads(smile.url, SMILE_LOAD_ATTEMPTS).then(() => {
          this.uploadedSmiles.update(list => [...list, smile]);
          this.smileUploading.set(false);
        });
      },
      error: (err: HttpErrorResponse) => {
        this.smileUploading.set(false);
        this.smileError.set(err.status === 409
          ? $localize`:@@postform.smileLimitReached:You have reached the limit of uploaded smiles. Delete some to upload new ones.`
          : $localize`:@@postform.smileUploadFailed:Failed to upload the smile.`);
      },
    });
  }

  /** Resolves once the image loads, or after the last failed attempt. */
  private whenImageLoads(url: string, attemptsLeft: number): Promise<void> {
    return new Promise(resolve => {
      const probe = new Image();
      probe.onload = () => resolve();
      probe.onerror = () => {
        if (attemptsLeft <= 1) {
          resolve();
          return;
        }
        setTimeout(() => this.whenImageLoads(url, attemptsLeft - 1).then(resolve), SMILE_LOAD_RETRY_MS);
      };
      probe.src = url;
    });
  }

  deleteUploadedSmile(smile: Smile) {
    this.smileError.set(null);
    this.smileService.delete(smile.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.uploadedSmiles.update(list => list.filter(s => s.id !== smile.id)),
      error: () => this.smileError.set($localize`:@@postform.smileDeleteFailed:Failed to delete the smile.`),
    });
  }

  toggleArrangingSmiles() {
    this.arrangingSmiles.update(on => !on);
  }

  /** Moves a smile within its own section (an admin category id, or 'uploaded') and saves the new order; reverts if saving fails. */
  moveSmile(section: number | 'uploaded', event: CdkDragDrop<Smile[]>) {
    if (event.previousIndex === event.currentIndex) return;
    const previousCategories = this.smileCategories();
    const previousUploaded = this.uploadedSmiles();
    const move = (list: Smile[]) => {
      const copy = [...list];
      moveItemInArray(copy, event.previousIndex, event.currentIndex);
      return copy;
    };
    const categories = section === 'uploaded'
      ? previousCategories
      : previousCategories.map(c => c.id === section ? { ...c, smiles: move(c.smiles) } : c);
    const uploaded = section === 'uploaded' ? move(previousUploaded) : previousUploaded;

    this.smileCategories.set(categories);
    this.uploadedSmiles.set(uploaded);
    this.smileError.set(null);
    this.smileService.saveOrder(categories, uploaded).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      error: () => {
        this.smileCategories.set(previousCategories);
        this.uploadedSmiles.set(previousUploaded);
        this.smileError.set($localize`:@@postform.smileOrderFailed:Failed to save the order of smiles.`);
      },
    });
  }
}
