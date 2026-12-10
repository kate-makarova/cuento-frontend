import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UnsavedChangesModalComponent } from './unsaved-changes-modal.component';

describe('UnsavedChangesModalComponent', () => {
  let fixture: ComponentFixture<UnsavedChangesModalComponent>;
  let el: HTMLElement;
  let discarded: jasmine.Spy;
  let keptEditing: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [UnsavedChangesModalComponent] }).compileComponents();
    fixture = TestBed.createComponent(UnsavedChangesModalComponent);
    discarded = jasmine.createSpy('discard');
    keptEditing = jasmine.createSpy('keepEditing');
    fixture.componentInstance.discard.subscribe(discarded);
    fixture.componentInstance.keepEditing.subscribe(keptEditing);
    fixture.detectChanges();
    el = fixture.nativeElement;
  });

  const query = (selector: string) => el.querySelector(selector) as HTMLElement;

  it('shows the warning title, text and both buttons', () => {
    expect(query('h2').textContent?.trim()).toBe('Discard unsaved changes?');
    expect(query('p').textContent).toContain('they will be lost');
    expect(query('button.discard').textContent?.trim()).toBe('Discard changes');
    expect(query('button.keep-editing').textContent?.trim()).toBe('Keep editing');
  });

  it('emits discard only when "Discard changes" is clicked', () => {
    query('button.discard').click();
    expect(discarded).toHaveBeenCalledTimes(1);
    expect(keptEditing).not.toHaveBeenCalled();
  });

  it('emits keepEditing only when "Keep editing" is clicked', () => {
    query('button.keep-editing').click();
    expect(keptEditing).toHaveBeenCalledTimes(1);
    expect(discarded).not.toHaveBeenCalled();
  });

  it('treats a backdrop click as keep editing', () => {
    query('.modal-overlay').click();
    expect(keptEditing).toHaveBeenCalledTimes(1);
    expect(discarded).not.toHaveBeenCalled();
  });

  it('emits nothing when the dialog content itself is clicked', () => {
    query('.modal-content').click();
    query('p').click();
    expect(keptEditing).not.toHaveBeenCalled();
    expect(discarded).not.toHaveBeenCalled();
  });

  it('treats Escape as keep editing', () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(keptEditing).toHaveBeenCalledTimes(1);
    expect(discarded).not.toHaveBeenCalled();
  });
});
