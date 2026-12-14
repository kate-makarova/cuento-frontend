import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { AdminSettingsComponent } from './admin-settings.component';
import { ApiService } from '../../services/api.service';
import { BoardService } from '../../services/board.service';
import { Board } from '../../models/Board';
import { signal } from '@angular/core';
import { Setting } from '../../models/Setting';

describe('AdminSettingsComponent', () => {
  let fixture: ComponentFixture<AdminSettingsComponent>;
  let posted: Setting[][];
  const board = signal<Partial<Board>>({ use_image_uploading: 'y' });

  const loaded: Setting[] = [
    { setting_name: 'site_name', setting_value: 'My forum' },
    { setting_name: 'posts_per_page', setting_value: '20' },
    { setting_name: 'user_avatar_less', setting_value: 'y' },
    { setting_name: 'visual_navlinks_after_header_panel', setting_value: 'n' },
    { setting_name: 'allow_custom_user_smiles', setting_value: 'y' },
    { setting_name: 'resize_custom_user_smiles', setting_value: 'n' },
    { setting_name: 'custom_user_smile_size', setting_value: '32' },
  ];

  beforeEach(async () => {
    posted = [];
    board.set({ use_image_uploading: 'y' });
    const api = {
      get: () => of(loaded.map(s => ({ ...s }))),
      post: (_path: string, body: Setting[]) => {
        posted.push(body.map(s => ({ ...s })));
        return of(undefined);
      },
    };

    await TestBed.configureTestingModule({
      imports: [AdminSettingsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ApiService, useValue: api }, { provide: BoardService, useValue: { board, loadBoard: () => {} } }],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminSettingsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const input = (id: string) => el().querySelector<HTMLInputElement>(`#${id}`)!;

  it('renders y/n settings as toggles reflecting their value', () => {
    expect(input('user_avatar_less').type).toBe('checkbox');
    expect(input('user_avatar_less').checked).toBe(true);
    expect(input('visual_navlinks_after_header_panel').type).toBe('checkbox');
    expect(input('visual_navlinks_after_header_panel').checked).toBe(false);
  });

  it('renders other settings as text inputs', () => {
    expect(input('site_name').type).toBe('text');
    expect(input('posts_per_page').type).toBe('text');
  });

  it('saves toggled settings as y / n', () => {
    input('user_avatar_less').click();
    input('visual_navlinks_after_header_panel').click();
    fixture.detectChanges();

    el().querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));

    const values = Object.fromEntries(posted[0].map(s => [s.setting_name, s.setting_value]));
    expect(values['user_avatar_less']).toBe('n');
    expect(values['visual_navlinks_after_header_panel']).toBe('y');
    expect(values['site_name']).toBe('My forum');
  });

  describe('user smiles group', () => {
    const smileFieldset = () => Array.from(el().querySelectorAll('fieldset'))
      .find(f => f.querySelector('legend')?.textContent?.trim() === 'User smiles')!;
    const note = () => smileFieldset().querySelector('.group-note')?.textContent?.trim();

    it('renders allow and resize as toggles and the size as a text input', () => {
      expect(input('allow_custom_user_smiles').type).toBe('checkbox');
      expect(input('allow_custom_user_smiles').checked).toBe(true);
      expect(input('resize_custom_user_smiles').type).toBe('checkbox');
      expect(input('resize_custom_user_smiles').checked).toBe(false);
      expect(input('custom_user_smile_size').type).toBe('text');
    });

    it('shows no note while image uploading is enabled', () => {
      expect(smileFieldset()).toBeDefined();
      expect(note()).toBeUndefined();
    });

    it('notes that image uploading must be enabled when it is off', () => {
      board.set({ use_image_uploading: 'n' });
      fixture.detectChanges();

      expect(note()).toBe('Requires image uploading to be enabled.');
    });
  });
});
