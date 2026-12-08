import { ChangeDetectionStrategy, Component, ElementRef, HostListener, inject, OnDestroy, Renderer2, ViewEncapsulation } from '@angular/core';

const GAP = 6;
const MARGIN = 8;

// [tooltip] in post HTML: <tooltip-box>visible<tooltip-text hidden>popup</tooltip-text></tooltip-box>.
// The popup is a copy of <tooltip-text> placed on <body> with fixed positioning, because post
// containers clip their overflow and would cut off anything positioned inside them.
// Styles are global (not encapsulated) so forum themes can restyle .tooltip-bubble.
@Component({
  selector: 'tooltip-box',
  standalone: true,
  template: '<ng-content></ng-content>',
  changeDetection: ChangeDetectionStrategy.Eager,
  encapsulation: ViewEncapsulation.None,
  host: { tabindex: '0' },
  styles: `
    tooltip-box {
      cursor: help;
      text-decoration: underline dotted;
      text-underline-offset: 3px;
    }
    .tooltip-bubble {
      position: fixed;
      z-index: 1000;
      max-width: min(320px, calc(100vw - 16px));
      padding: 6px 10px;
      border-radius: 4px;
      background: rgba(30, 30, 30, 0.95);
      color: #fff;
      font-size: 13px;
      line-height: 1.4;
      white-space: normal;
      overflow-wrap: anywhere;
      pointer-events: none;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
    }
  `,
})
export class TooltipBoxComponent implements OnDestroy {
  private el = inject(ElementRef);
  private renderer = inject(Renderer2);
  private bubble: HTMLElement | null = null;

  @HostListener('mouseenter')
  @HostListener('focusin')
  show() {
    const bubble = this.bubble ?? this.createBubble();
    if (!bubble) return;
    this.renderer.setStyle(bubble, 'display', 'block');
    this.place(bubble, (this.el.nativeElement as HTMLElement).getBoundingClientRect());
  }

  @HostListener('mouseleave')
  @HostListener('focusout')
  @HostListener('window:scroll')
  hide() {
    if (this.bubble) this.renderer.setStyle(this.bubble, 'display', 'none');
  }

  ngOnDestroy() {
    if (this.bubble) this.renderer.removeChild(this.bubble.parentNode, this.bubble);
  }

  // Copies the hidden <tooltip-text> into a bubble on <body>; null when the tooltip has no text.
  private createBubble(): HTMLElement | null {
    const host = this.el.nativeElement as HTMLElement;
    const text = Array.from(host.children).find(child => child.tagName === 'TOOLTIP-TEXT');
    if (!text) return null;
    const bubble = this.renderer.createElement('div') as HTMLElement;
    this.renderer.addClass(bubble, 'tooltip-bubble');
    this.renderer.setAttribute(bubble, 'role', 'tooltip');
    for (const node of Array.from(text.childNodes)) {
      this.renderer.appendChild(bubble, node.cloneNode(true));
    }
    this.renderer.appendChild(document.body, bubble);
    this.bubble = bubble;
    return bubble;
  }

  // Above the anchor, or below it when there is no room; kept inside the viewport horizontally.
  private place(bubble: HTMLElement, anchor: DOMRect) {
    const size = bubble.getBoundingClientRect();
    const above = anchor.top - size.height - GAP;
    const top = above >= MARGIN ? above : anchor.bottom + GAP;
    const left = Math.max(MARGIN, Math.min(anchor.left, window.innerWidth - size.width - MARGIN));
    this.renderer.setStyle(bubble, 'top', `${top}px`);
    this.renderer.setStyle(bubble, 'left', `${left}px`);
  }
}
