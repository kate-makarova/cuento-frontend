import { ComponentFixture, TestBed, fakeAsync, tick, discardPeriodicTasks } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ActivatedRoute } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CharacterProfileEditComponent, PREVIEW_DELAY_MS } from './character-profile-edit.component';
import { ApiService } from '../services/api.service';
import { CharacterProfile } from '../models/Character';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { By } from '@angular/platform-browser';
import { EntityAccessComponent } from '../components/entity-access/entity-access.component';

@Component({ selector: 'app-entity-access', changeDetection: ChangeDetectionStrategy.Eager, template: '' })
class MockEntityAccessComponent {
  @Input() entityType = '';
  @Input() entityId = 0;
}

describe('CharacterProfileEditComponent', () => {
  let component: CharacterProfileEditComponent;
  let fixture: ComponentFixture<CharacterProfileEditComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CharacterProfileEditComponent, HttpClientTestingModule, RouterTestingModule]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CharacterProfileEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('CharacterProfileEditComponent – live preview', () => {
  let fixture: ComponentFixture<CharacterProfileEditComponent>;
  let api: jasmine.SpyObj<ApiService>;

  const template = {
    fields: [{ machine_field_name: 'bio', human_field_name: 'Bio', field_type: 'text', content_field_type: 'long_text', order: 1 }],
    blocks: [],
    block_settings: [],
  };
  const savedProfile = {
    id: 3, character_id: 7, character_name: 'Erzulie', avatar: '', is_mask: false, mask_name: null, signature: '',
    custom_fields: { field_config: template.fields, custom_fields: { bio: { content: 'Saved bio', content_html: 'Saved bio' } } },
  };

  function previewResponse(overrides: Partial<CharacterProfile> = {}): CharacterProfile {
    return {
      ...savedProfile,
      factions: [],
      signature_html: '<i>sig</i>',
      custom_fields: { field_config: template.fields as any, custom_fields: { bio: { content: 'x', content_html: '<b>Preview bio</b>' } } },
      ...overrides,
    } as CharacterProfile;
  }

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post']);
    api.get.and.callFake(((url: string) => {
      if (url === 'template/character_profile/get') return of(template);
      if (url.startsWith('character-profile/get/')) return of(savedProfile);
      return of([]);
    }) as any);
    api.post.and.returnValue(of(previewResponse()) as any);

    await TestBed.configureTestingModule({
      imports: [CharacterProfileEditComponent, RouterTestingModule],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { params: of({ id: '7' }) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CharacterProfileEditComponent);
    fixture.detectChanges();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const panel = () => el().querySelector('.profile-preview-panel');
  const previewCalls = () => api.post.calls.all().filter(c => c.args[0] === 'character-profile/preview');

  function togglePreview() {
    (el().querySelector('.profile-preview-toggle button') as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  function typeInBio(value: string) {
    const textarea = el().querySelector('textarea[name="bio"]') as HTMLTextAreaElement;
    textarea.value = value;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }

  describe('unsaved changes', () => {
    const modal = () => el().querySelector('app-unsaved-changes-modal');
    const focusBio = () => el().querySelector('textarea[name="bio"]')!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

    it('leaves without asking when nothing changed', async () => {
      focusBio();
      expect(await fixture.componentInstance.confirmLeave()).toBeTrue();
      fixture.detectChanges();
      expect(modal()).toBeNull();
    });

    it('asks before leaving after a field was edited', () => {
      focusBio();
      typeInBio('New bio');
      fixture.componentInstance.confirmLeave();
      fixture.detectChanges();
      expect(modal()?.textContent).toContain('Discard unsaved changes?');
    });

    it('leaves without asking once the edit is saved', async () => {
      focusBio();
      typeInBio('New bio');
      el().querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      expect(api.post.calls.mostRecent().args[0]).toBe('character-profile/update/7');
      expect(await fixture.componentInstance.confirmLeave()).toBeTrue();
    });
  });

  it('starts closed and opens with a preview loaded right away', fakeAsync(() => {
    expect(panel()).toBeNull();

    togglePreview();
    tick(0);
    fixture.detectChanges();

    expect(panel()).not.toBeNull();
    expect(previewCalls().length).toBe(1);
    const body = previewCalls()[0].args[1];
    expect(body.character_id).toBe(7);
    expect(body.custom_fields.bio.content).toBe('Saved bio');
    expect(panel()!.querySelector('#bio')!.innerHTML).toBe('<b>Preview bio</b>');
    expect(panel()!.querySelector('.post-signature')!.innerHTML).toBe('<i>sig</i>');
    expect(panel()!.querySelector('.post-body .post-content')!.textContent).toMatch(/^Lorem ipsum/);
  }));

  it('refreshes 3 seconds after the user stops typing', fakeAsync(() => {
    togglePreview();
    tick(0);
    api.post.calls.reset();

    typeInBio('first');
    tick(2000);
    typeInBio('second');
    tick(PREVIEW_DELAY_MS - 1);
    expect(previewCalls().length).toBe(0);

    tick(1);
    expect(previewCalls().length).toBe(1);
    expect(previewCalls()[0].args[1].custom_fields.bio.content).toBe('second');
  }));

  it('shows a waiting indicator until the typed text is previewed', fakeAsync(() => {
    togglePreview();
    tick(0);
    fixture.detectChanges();
    const pending = () => panel()!.querySelector('.profile-preview-pending');
    const stale = () => panel()!.querySelector('.post.profile-preview-stale');
    expect(pending()).toBeNull();

    typeInBio('typing');
    fixture.detectChanges();
    expect(pending()!.textContent!.trim()).toBe('Waiting for you to stop typing…');
    expect(stale()).not.toBeNull();

    tick(PREVIEW_DELAY_MS);
    fixture.detectChanges();
    expect(pending()).toBeNull();
    expect(stale()).toBeNull();
  }));

  it('stops refreshing once closed', fakeAsync(() => {
    togglePreview();
    tick(0);
    togglePreview();
    api.post.calls.reset();

    expect(panel()).toBeNull();
    typeInBio('typed while closed');
    tick(PREVIEW_DELAY_MS);
    expect(previewCalls().length).toBe(0);
  }));

  it('shows the signature error instead of the signature', fakeAsync(() => {
    api.post.and.returnValue(of(previewResponse({
      signature_html: null,
      signature_error: { code: 'unclosed', tag: 'b', message: 'The [b] tag is never closed.' },
    })) as any);

    togglePreview();
    tick(0);
    fixture.detectChanges();

    expect(panel()!.querySelector('.post-signature')).toBeNull();
    expect(panel()!.querySelector('.post-body .bbcode-error')!.textContent!.trim()).toBe('The [b] tag is never closed.');
  }));

  it('shows a message when the preview request fails', fakeAsync(() => {
    api.post.and.returnValue(throwError(() => ({ status: 500 })) as any);

    togglePreview();
    tick(0);
    fixture.detectChanges();

    expect(panel()!.querySelector('.bbcode-error')!.textContent!.trim()).toBe('The preview could not be loaded.');
  }));

  it('shows the backend message when saving is rejected', fakeAsync(() => {
    api.post.and.returnValue(throwError(() => ({ error: { error: 'The [spoiler] tag is not allowed in profiles.' } })) as any);

    (el().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(el().querySelector('.save-error')!.textContent!.trim()).toBe('The [spoiler] tag is not allowed in profiles.');
    tick(3000);
    discardPeriodicTasks();
  }));
});

describe('CharacterProfileEditComponent – avatar upload route', () => {
  let api: jasmine.SpyObj<ApiService>;

  async function create(isMask: boolean) {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post']);
    api.get.and.returnValue(of({ fields: [], blocks: [], block_settings: [] }) as any);
    api.post.and.returnValue(of({ avatar: 'https://example.com/new.png' }) as any);
    await TestBed.configureTestingModule({
      imports: [CharacterProfileEditComponent, RouterTestingModule],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { params: of({ id: '9' }) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(CharacterProfileEditComponent);
    fixture.componentRef.setInput('is_mask', isMask);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('uploads mask avatars to the mask endpoint', async () => {
    const component = await create(true);
    component.characterProfileAvatarUploadFn!(new File(['x'], 'a.png')).subscribe();
    expect(api.post.calls.mostRecent().args[0]).toBe('mask/9/avatar');
  });

  it('uploads character profile avatars to the profile endpoint', async () => {
    const component = await create(false);
    component.characterProfileAvatarUploadFn!(new File(['x'], 'a.png')).subscribe();
    expect(api.post.calls.mostRecent().args[0]).toBe('character-profile/9/avatar');
  });
});

describe('CharacterProfileEditComponent – access panel', () => {
  let fixture: ComponentFixture<CharacterProfileEditComponent>;
  let component: CharacterProfileEditComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CharacterProfileEditComponent, HttpClientTestingModule, RouterTestingModule]
    })
    .overrideComponent(CharacterProfileEditComponent, {
      remove: { imports: [EntityAccessComponent] },
      add: { imports: [MockEntityAccessComponent] },
    })
    .compileComponents();

    fixture = TestBed.createComponent(CharacterProfileEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const accessPanel = () => fixture.debugElement.query(By.directive(MockEntityAccessComponent));
  const show = (profile: Partial<CharacterProfile>) => {
    component.currentProfileData.set({
      id: 3, character_id: 7, character_name: 'Erzulie', avatar: '', is_mask: false, mask_name: null,
      custom_fields: { custom_fields: {}, field_config: [] }, ...profile,
    } as CharacterProfile);
    fixture.detectChanges();
  };

  it('shows the panel for a character profile the viewer may manage access to', () => {
    show({ can_manage_access: true });
    const panel = accessPanel().componentInstance as MockEntityAccessComponent;
    expect(panel.entityType).toBe('character_profile');
    expect(panel.entityId).toBe(3);
    expect((fixture.nativeElement as HTMLElement).querySelector('.profile-preview-toggle app-entity-access')).not.toBeNull();
  });

  it('shows the panel for a mask under the mask type', () => {
    show({ id: 9, character_id: null, is_mask: true, can_manage_access: true });
    const panel = accessPanel().componentInstance as MockEntityAccessComponent;
    expect(panel.entityType).toBe('mask');
    expect(panel.entityId).toBe(9);
  });

  it('hides the panel when the viewer may not manage access', () => {
    show({ can_manage_access: false });
    expect(accessPanel()).toBeNull();
  });

  it('hides the panel before anything is loaded', () => {
    expect(accessPanel()).toBeNull();
  });
});
