import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { CharacterActivationService } from '../../services/character-activation.service';
import { ReclaimWantedModalComponent } from './reclaim-wanted-modal.component';

describe('ReclaimWantedModalComponent', () => {
  let fixture: ComponentFixture<ReclaimWantedModalComponent>;
  let activation: CharacterActivationService;
  let api: jasmine.SpyObj<ApiService>;
  let el: HTMLElement;

  const query = (selector: string) => el.querySelector(selector) as HTMLElement | null;

  function openPrompt() {
    activation.activate(7).subscribe();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    api = jasmine.createSpyObj('ApiService', ['get', 'post']);
    api.get.and.returnValue(of({ wanted_character: { id: 3, name: 'Baron' } }));
    api.post.and.returnValue(of({ character_status: 0, topic_status: 0 }));
    await TestBed.configureTestingModule({
      imports: [ReclaimWantedModalComponent],
      providers: [{ provide: ApiService, useValue: api }],
    }).compileComponents();
    activation = TestBed.inject(CharacterActivationService);
    fixture = TestBed.createComponent(ReclaimWantedModalComponent);
    fixture.detectChanges();
    el = fixture.nativeElement;
  });

  it('renders nothing while no question is open', () => {
    expect(query('.modal-overlay')).toBeNull();
  });

  it('names the wanted character and shows all three choices', () => {
    openPrompt();
    expect(query('h2')?.textContent?.trim()).toBe('Claim the wanted character again?');
    expect(query('p')?.textContent).toContain('«Baron»');
    expect(query('button.reclaim')?.textContent?.trim()).toBe('Activate and claim');
    expect(query('button.skip')?.textContent?.trim()).toBe('Activate only');
    expect(query('button.cancel')?.textContent?.trim()).toBe('Cancel');
  });

  it('"Activate and claim" re-claims and closes the dialog', () => {
    openPrompt();
    query('button.reclaim')!.click();
    fixture.detectChanges();

    expect(api.post).toHaveBeenCalledWith('character/activate/7', { reclaim_wanted: true });
    expect(query('.modal-overlay')).toBeNull();
  });

  it('"Activate only" activates without re-claiming', () => {
    openPrompt();
    query('button.skip')!.click();
    expect(api.post).toHaveBeenCalledWith('character/activate/7', { reclaim_wanted: false });
  });

  it('Cancel, backdrop click and Escape all cancel the activation', () => {
    openPrompt();
    query('button.cancel')!.click();
    fixture.detectChanges();
    expect(query('.modal-overlay')).toBeNull();

    openPrompt();
    query('.modal-overlay')!.click();
    fixture.detectChanges();
    expect(query('.modal-overlay')).toBeNull();

    openPrompt();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(query('.modal-overlay')).toBeNull();

    expect(api.post).not.toHaveBeenCalled();
  });

  it('ignores clicks inside the dialog content', () => {
    openPrompt();
    query('.modal-content')!.click();
    fixture.detectChanges();
    expect(query('.modal-overlay')).not.toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  });
});
