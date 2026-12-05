import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { EpisodeCreateComponent } from './episode-create.component';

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
});
