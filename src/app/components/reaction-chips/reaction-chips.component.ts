import { ChangeDetectionStrategy, Component, ElementRef, HostListener, inject, input, output, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PostReaction } from '../../models/Post';

const NO_IDS: ReadonlySet<number> = new Set();

/**
 * A post's reaction chips: image, count, and a "who reacted" list. The list (and the remove button on
 * the viewer's own reactions) shows on hover and, for touch screens where tapping gives no hover, on a
 * tap that opens the chip. The host is display: contents, so the chips lay out in the parent's
 * .post-reactions row.
 */
@Component({
  selector: 'app-reaction-chips',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './reaction-chips.component.html',
  styleUrl: './reaction-chips.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReactionChipsComponent {
  private host = inject(ElementRef<HTMLElement>);
  private document = inject(DOCUMENT);

  reactions = input.required<PostReaction[]>();
  /** Reaction ids the viewer may take back; empty for read-only lists. */
  removableIds = input<ReadonlySet<number>>(NO_IDS);
  remove = output<number>();

  /** The chip opened by tap or keyboard, if any. */
  openId = signal<number | null>(null);
  /** The open chip is in the right half of the screen: its list lines up with the chip's right edge. */
  alignEnd = signal(false);

  toggle(reactionId: number, chip: HTMLElement) {
    if (this.openId() === reactionId) {
      this.openId.set(null);
      return;
    }
    const box = chip.getBoundingClientRect();
    this.alignEnd.set(box.left + box.width / 2 > this.document.documentElement.clientWidth / 2);
    this.openId.set(reactionId);
  }

  onKeydown(event: Event, reactionId: number, chip: HTMLElement) {
    event.preventDefault();
    this.toggle(reactionId, chip);
  }

  onRemove(event: Event, reactionId: number) {
    event.stopPropagation();
    this.openId.set(null);
    this.remove.emit(reactionId);
  }

  // pointerdown, not click: iOS fires no click for taps on non-interactive elements.
  @HostListener('document:pointerdown', ['$event'])
  closeOnOutsideTap(event: Event) {
    if (this.openId() !== null && !this.host.nativeElement.contains(event.target as Node)) {
      this.openId.set(null);
    }
  }
}
