import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';
import { UserProfileComponent } from './user-profile.component';
import { ApiService } from '../services/api.service';
import { UserService } from '../services/user.service';
import { UserProfileResponse } from '../models/User';

describe('UserProfileComponent', () => {
  let component: UserProfileComponent;
  let fixture: ComponentFixture<UserProfileComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserProfileComponent, HttpClientTestingModule]
    })
    .compileComponents();

    fixture = TestBed.createComponent(UserProfileComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('UserProfileComponent – edit permissions', () => {
  let fixture: ComponentFixture<UserProfileComponent>;
  let userService: UserService;

  const baseProfile: UserProfileResponse = {
    user_id: 5, username: 'Kate', user_status: 0, archive_date: null, archive_reason: null,
    registration_date: '', registration_date_localized: '1 Jan 2026', avatar: '',
    characters: [{ id: 7, name: 'Erzulie', character_status: 0 } as any],
    masks: [{ id: 9, name: 'Masked' } as any],
    total_posts: 0, total_general_posts: 0,
  };

  beforeEach(async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post']);
    api.get.and.returnValue(of(baseProfile) as any);
    await TestBed.configureTestingModule({
      imports: [UserProfileComponent, RouterTestingModule],
      providers: [{ provide: ApiService, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(UserProfileComponent);
    userService = TestBed.inject(UserService);
  });

  function render(flags: Partial<UserProfileResponse>) {
    userService.userProfileSignal.set({ ...baseProfile, ...flags });
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const editLinks = () => Array.from(el().querySelectorAll('a.edit-link')).map(a => a.getAttribute('href'));
  const editUserButton = () => Array.from(el().querySelectorAll('button')).find(b => b.textContent!.trim() === 'Edit user');

  it('shows no edit controls without permissions', () => {
    render({});
    expect(editLinks()).toEqual([]);
    expect(editUserButton()).toBeUndefined();
  });

  it('shows character and mask edit links when allowed', () => {
    render({ can_edit_character_profiles: true, can_edit_masks: true });
    expect(editLinks()).toEqual(['/character-profile-update/7', '/character-profile-update/9?is_mask=true']);
  });

  it('opens the edit modal from the Edit user button', () => {
    render({ can_edit_user_data: true });
    expect(el().querySelector('app-user-edit-modal')).toBeNull();

    editUserButton()!.click();
    fixture.detectChanges();

    expect(el().querySelector('app-user-edit-modal')).not.toBeNull();
  });
});
