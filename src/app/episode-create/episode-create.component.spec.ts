import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { EpisodeCreateComponent } from './episode-create.component';
import { PreviewService } from '../services/preview.service';

describe('EpisodeCreateComponent', () => {
  let component: EpisodeCreateComponent;
  let fixture: ComponentFixture<EpisodeCreateComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EpisodeCreateComponent, HttpClientTestingModule, RouterTestingModule]
    })
    .compileComponents();

    fixture = TestBed.createComponent(EpisodeCreateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('delete topic button', () => {
    const deleteButton = () => (fixture.nativeElement as HTMLElement).querySelector('button.topic-delete') as HTMLElement | null;
    const render = (editing: boolean, canDelete: boolean) => {
      fixture = TestBed.createComponent(EpisodeCreateComponent);
      component = fixture.componentInstance;
      if (editing) {
        fixture.componentRef.setInput('initialData', { id: 1 } as any);
        component.cancel.subscribe(() => {});
      }
      fixture.componentRef.setInput('canDelete', canDelete);
      fixture.detectChanges();
    };

    it('is shown in edit mode when canDelete is true and emits deleteTopic on click', () => {
      render(true, true);
      const emitted = jasmine.createSpy('deleteTopic');
      component.deleteTopic.subscribe(emitted);
      expect(deleteButton()?.textContent?.trim()).toBe('Delete');
      deleteButton()!.click();
      expect(emitted).toHaveBeenCalledTimes(1);
    });

    it('is hidden in edit mode when canDelete is false', () => {
      render(true, false);
      expect(deleteButton()).toBeNull();
    });

    it('is hidden when creating a new topic', () => {
      render(false, true);
      expect(deleteButton()).toBeNull();
    });
  });

  describe('unsaved changes', () => {
    const root = () => fixture.nativeElement as HTMLElement;
    const modal = () => root().querySelector('app-unsaved-changes-modal');
    const flush = () => new Promise(resolve => setTimeout(resolve));
    let cancelled: jasmine.Spy;

    const render = (editing: boolean) => {
      fixture = TestBed.createComponent(EpisodeCreateComponent);
      component = fixture.componentInstance;
      cancelled = jasmine.createSpy('cancel');
      if (editing) {
        fixture.componentRef.setInput('initialData', { id: 1, name: 'Duel' } as any);
        component.cancel.subscribe(cancelled);
      }
      fixture.detectChanges();
    };

    const editSubject = (value: string) => {
      const input = root().querySelector('input[name="req_subject"]') as HTMLInputElement;
      input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };

    const submit = (buttonName: 'submit' | 'preview') => {
      const form = root().querySelector('form') as HTMLFormElement;
      const submitter = root().querySelector(`input[name="${buttonName}"]`) as HTMLInputElement;
      form.dispatchEvent(new SubmitEvent('submit', { submitter, cancelable: true }));
    };

    const clickCancel = async () => {
      (root().querySelector('.formsubmit button:not(.topic-delete)') as HTMLButtonElement).click();
      fixture.detectChanges();
      await flush();
      fixture.detectChanges();
    };

    it('cancels at once when nothing changed', async () => {
      render(true);
      root().querySelector('input[name="req_subject"]')!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      await clickCancel();
      expect(modal()).toBeNull();
      expect(cancelled).toHaveBeenCalledTimes(1);
    });

    it('asks before cancelling an edited form and cancels on discard', async () => {
      render(true);
      editSubject('Rematch');
      await clickCancel();
      expect(modal()?.textContent).toContain('Discard unsaved changes?');
      expect(cancelled).not.toHaveBeenCalled();

      (modal()!.querySelector('button.discard') as HTMLButtonElement).click();
      await flush();
      fixture.detectChanges();
      expect(modal()).toBeNull();
      expect(cancelled).toHaveBeenCalledTimes(1);
    });

    it('stays in the form on keep editing', async () => {
      render(true);
      editSubject('Rematch');
      await clickCancel();
      (modal()!.querySelector('button.keep-editing') as HTMLButtonElement).click();
      await flush();
      fixture.detectChanges();
      expect(modal()).toBeNull();
      expect(cancelled).not.toHaveBeenCalled();
    });

    it('does not count a value changed back to the original', async () => {
      render(true);
      editSubject('Rematch');
      editSubject('Duel');
      expect(await component.confirmLeave()).toBeTrue();
    });

    it('lets the page go to Preview without asking', async () => {
      render(false);
      spyOn(component.episodeService, 'previewEpisode').and.returnValue(of({ name: 'Rematch' }));
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      editSubject('Rematch');
      submit('preview');
      expect(await component.confirmLeave()).toBeTrue();
    });

    it('lets the page leave after the scene is created', async () => {
      render(false);
      spyOn(component.episodeService, 'createEpisode').and.returnValue(of({ topic_id: 5 }));
      const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      editSubject('Rematch');
      submit('submit');
      expect(navigate).toHaveBeenCalledWith(['/viewtopic', 5]);
      expect(await component.confirmLeave()).toBeTrue();
    });

    it('treats content brought back from Preview as unsaved', () => {
      TestBed.inject(PreviewService).set({ formType: 'episode', formPayload: { name: 'Rematch' } } as any);
      render(false);
      component.confirmLeave();
      fixture.detectChanges();
      expect(modal()).not.toBeNull();
    });
  });
});
