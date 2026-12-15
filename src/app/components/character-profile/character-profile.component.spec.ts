import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { CharacterProfileComponent } from './character-profile.component';
import { CharacterProfile } from '../../models/Character';

describe('CharacterProfileComponent', () => {
  let component: CharacterProfileComponent;
  let fixture: ComponentFixture<CharacterProfileComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CharacterProfileComponent, HttpClientTestingModule]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CharacterProfileComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('CharacterProfileComponent – preview profile', () => {
  let fixture: ComponentFixture<CharacterProfileComponent>;

  function profile(overrides: Partial<CharacterProfile> = {}): CharacterProfile {
    return {
      id: 0,
      character_id: 7,
      character_name: 'Erzulie',
      avatar: 'https://example.com/a.png',
      is_mask: false,
      mask_name: null,
      factions: [{ id: 1, name: 'Court', icon: 'https://example.com/court.png' } as any],
      custom_fields: {
        field_config: [
          { machine_field_name: 'bio', human_field_name: 'Bio', field_type: 'text', content_field_type: 'long_text', order: 1 },
          { machine_field_name: 'motto', human_field_name: 'Motto', field_type: 'text', content_field_type: 'long_text', order: 2 },
        ],
        custom_fields: {
          bio: { content: '[b]Hi[/b]', content_html: '<b>Hi</b>' },
          motto: { content: '[spoiler]x', content_html: '', bbcode_error: { code: 'forbidden', tag: 'spoiler', message: 'The [spoiler] tag is not allowed in profiles.' } },
        },
      },
      ...overrides,
    };
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CharacterProfileComponent, HttpClientTestingModule]
    }).compileComponents();
    fixture = TestBed.createComponent(CharacterProfileComponent);
  });

  function render(p: CharacterProfile) {
    fixture.componentRef.setInput('previewProfile', p);
    fixture.detectChanges();
  }

  it('shows the name, factions and rendered fields without the character selector', () => {
    render(profile());
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.pa-author')!.textContent!.trim()).toBe('Erzulie');
    expect(el.querySelector('.faction-badge')!.textContent!.trim()).toBe('Court');
    expect(el.querySelector('#bio')!.innerHTML).toBe('<b>Hi</b>');
    expect(el.querySelector('.character-selector')).toBeNull();
  });

  it('shows the error instead of a field with invalid BBCode', () => {
    render(profile());
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.bbcode-error')!.textContent!.trim()).toBe('The [spoiler] tag is not allowed in profiles.');
    expect(el.querySelector('#motto')).toBeNull();
  });

  it('updates when a new preview arrives', () => {
    render(profile());
    render(profile({ character_name: 'Renamed', factions: [] }));
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.pa-author')!.textContent!.trim()).toBe('Renamed');
    expect(el.querySelector('.faction-badge')).toBeNull();
  });

  it('prefixes mask names', () => {
    render(profile({ is_mask: true, mask_name: 'Masked', character_id: null }));
    expect(fixture.nativeElement.querySelector('.pa-author').textContent.trim()).toBe('🎭 Masked');
  });
});
