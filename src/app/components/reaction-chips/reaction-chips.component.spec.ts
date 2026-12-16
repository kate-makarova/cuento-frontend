import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ReactionChipsComponent } from './reaction-chips.component';
import { PostReaction } from '../../models/Post';

@Component({
  standalone: true,
  imports: [ReactionChipsComponent],
  template: `<p class="outside">Elsewhere</p>
             <div class="post-reactions">
               <app-reaction-chips [reactions]="reactions()" [removableIds]="removable()" (remove)="removed.push($event)" />
             </div>`,
})
class HostComponent {
  reactions = signal<PostReaction[]>([
    { reaction_id: 3, url: 'r3.png', number: 2, users: [{ id: 1, name: 'Alba' }, { id: 2, name: 'Bram' }] },
    { reaction_id: 4, url: 'r4.png', number: 1, users: [{ id: 3, name: 'Cora' }] },
  ]);
  removable = signal<ReadonlySet<number>>(new Set([3]));
  removed: number[] = [];
}

describe('ReactionChipsComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let el: HTMLElement;

  const chips = () => Array.from(el.querySelectorAll<HTMLElement>('.reaction-chip'));
  const openChips = () => chips().filter(c => c.classList.contains('open'));
  const tooltipShown = (chip: HTMLElement) => getComputedStyle(chip.querySelector('.reaction-tooltip')!).display !== 'none';
  const removeShown = (chip: HTMLElement) => {
    const btn = chip.querySelector<HTMLElement>('.reaction-remove-btn');
    return !!btn && getComputedStyle(btn).display !== 'none';
  };
  const tap = (target: HTMLElement) => {
    target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    target.click();
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HostComponent], providers: [provideRouter([])] });
    fixture = TestBed.createComponent(HostComponent);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    fixture.detectChanges();
  });

  afterEach(() => el.remove());

  it('renders a chip per reaction with its count and who reacted', () => {
    expect(chips().length).toBe(2);
    expect(chips()[0].querySelector('.reaction-count')!.textContent).toBe('2');
    expect(Array.from(chips()[0].querySelectorAll('.reaction-tooltip a')).map(a => a.textContent)).toEqual(['Alba', 'Bram']);
  });

  it('keeps the "who reacted" list hidden until the chip is opened', () => {
    expect(tooltipShown(chips()[0])).toBeFalse();
    tap(chips()[0]);
    expect(tooltipShown(chips()[0])).toBeTrue();
    expect(chips()[0].getAttribute('aria-expanded')).toBe('true');
  });

  it('closes an open chip on a second tap', () => {
    tap(chips()[0]);
    tap(chips()[0]);
    expect(openChips().length).toBe(0);
  });

  it('keeps only one chip open', () => {
    tap(chips()[0]);
    tap(chips()[1]);
    expect(openChips()).toEqual([chips()[1]]);
  });

  it('closes on a tap outside the chips', () => {
    tap(chips()[0]);
    tap(el.querySelector<HTMLElement>('.outside')!);
    expect(openChips().length).toBe(0);
  });

  it('opens with Enter from the keyboard', () => {
    chips()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(openChips()).toEqual([chips()[1]]);
  });

  it('shows the remove button only on removable reactions, once the chip is open', () => {
    expect(chips()[1].querySelector('.reaction-remove-btn')).toBeNull();
    expect(removeShown(chips()[0])).toBeFalse();
    tap(chips()[0]);
    expect(removeShown(chips()[0])).toBeTrue();
  });

  it('emits the reaction id on remove without toggling the chip', () => {
    tap(chips()[0]);
    tap(chips()[0].querySelector<HTMLElement>('.reaction-remove-btn')!);
    expect(fixture.componentInstance.removed).toEqual([3]);
    expect(openChips().length).toBe(0);
  });

  it('never shows a remove button in a read-only list', () => {
    fixture.componentInstance.removable.set(new Set());
    fixture.detectChanges();
    expect(el.querySelectorAll('.reaction-remove-btn').length).toBe(0);
  });
});
