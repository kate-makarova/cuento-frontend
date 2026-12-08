import { Component, CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TooltipBoxComponent } from './tooltip-box.component';

// Hosts the tooltip the same way rendered post HTML does.
@Component({
  standalone: true,
  imports: [TooltipBoxComponent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    @if (withText()) {
      <tooltip-box>NASA<tooltip-text hidden=""><b>Space</b><br>agency</tooltip-text></tooltip-box>
    } @else {
      <tooltip-box>NASA</tooltip-box>
    }
  `,
})
class HostComponent {
  withText = signal(true);
}

describe('TooltipBoxComponent', () => {
  let fixture: ComponentFixture<HostComponent>;

  function render(withText = true): HTMLElement {
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.withText.set(withText);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('tooltip-box');
  }

  const bubble = () => document.body.querySelector<HTMLElement>('.tooltip-bubble');

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
  });

  afterEach(() => fixture.destroy());

  it('is focusable so a tap opens it on touch screens', () => {
    expect(render().getAttribute('tabindex')).toBe('0');
  });

  it('shows a copy of the tooltip text on hover', () => {
    const box = render();
    box.dispatchEvent(new MouseEvent('mouseenter'));

    const tip = bubble()!;
    expect(tip.getAttribute('role')).toBe('tooltip');
    expect(tip.innerHTML).toBe('<b>Space</b><br>agency');
    expect(tip.style.display).toBe('block');
    expect(tip.parentElement).toBe(document.body);
    expect(box.querySelector('tooltip-text')!.hasAttribute('hidden')).toBeTrue();
  });

  it('shows on focus', () => {
    render().dispatchEvent(new FocusEvent('focusin'));
    expect(bubble()!.style.display).toBe('block');
  });

  it('hides when the pointer leaves', () => {
    const box = render();
    box.dispatchEvent(new MouseEvent('mouseenter'));
    box.dispatchEvent(new MouseEvent('mouseleave'));
    expect(bubble()!.style.display).toBe('none');
  });

  it('hides when focus leaves', () => {
    const box = render();
    box.dispatchEvent(new FocusEvent('focusin'));
    box.dispatchEvent(new FocusEvent('focusout'));
    expect(bubble()!.style.display).toBe('none');
  });

  it('hides on scroll', () => {
    render().dispatchEvent(new MouseEvent('mouseenter'));
    window.dispatchEvent(new Event('scroll'));
    expect(bubble()!.style.display).toBe('none');
  });

  it('shows nothing when there is no tooltip text', () => {
    render(false).dispatchEvent(new MouseEvent('mouseenter'));
    expect(bubble()).toBeNull();
  });

  it('opens above the anchor when there is room', () => {
    const box = render();
    spyOn(box, 'getBoundingClientRect').and.returnValue(new DOMRect(40, 300, 50, 20));
    box.dispatchEvent(new MouseEvent('mouseenter'));

    const tip = bubble()!;
    expect(parseFloat(tip.style.top) + tip.getBoundingClientRect().height).toBe(300 - 6);
    expect(tip.style.left).toBe('40px');
  });

  it('opens below the anchor when there is no room above', () => {
    const box = render();
    spyOn(box, 'getBoundingClientRect').and.returnValue(new DOMRect(40, 0, 50, 20));
    box.dispatchEvent(new MouseEvent('mouseenter'));

    expect(bubble()!.style.top).toBe('26px');
  });

  it('removes the bubble when destroyed', () => {
    render().dispatchEvent(new MouseEvent('mouseenter'));
    fixture.destroy();
    expect(bubble()).toBeNull();
  });
});
