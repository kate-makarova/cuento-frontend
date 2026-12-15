import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { UserSummaryComponent } from './user-summary.component';
import { ApiService } from '../../services/api.service';
import { FeatureService } from '../../services/feature.service';
import { CurrencyService } from '../../services/currency.service';
import { UserProfileResponse } from '../../models/User';

@Component({
  standalone: true,
  imports: [UserSummaryComponent],
  template: `<div class="main-item user-minimal-info" app-user-summary [profile]="profile()" [isOwn]="isOwn()"
                  (editUser)="edits = edits + 1"></div>`,
})
class HostComponent {
  profile = signal<UserProfileResponse>({
    user_id: 5, username: 'Kate', user_status: 0, archive_date: null, archive_reason: null,
    registration_date: '', registration_date_localized: '1 Jan 2026', avatar: '/avatars/kate.png',
    characters: [], masks: [], total_posts: 12, total_general_posts: 3,
  });
  isOwn = signal(false);
  edits = 0;
}

describe('UserSummaryComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let currencyActive: boolean;

  beforeEach(() => {
    currencyActive = false;
    const api = {
      get: (endpoint: string) => {
        if (endpoint === 'features') return of([{ key: 'currency', is_active: currencyActive }]);
        if (endpoint === 'currency/settings') return of({ currency_name: 'Gold', icon_url: '' });
        return of([]);
      },
    };
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
    });
  });

  function create(changes: Partial<UserProfileResponse> = {}, isOwn = false) {
    TestBed.inject(FeatureService).loadFeatures().subscribe();
    TestBed.inject(CurrencyService).loadSettings();
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.profile.update(p => ({ ...p, ...changes }));
    fixture.componentInstance.isOwn.set(isOwn);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const links = () => Array.from(el().querySelectorAll('.profile-actions a')).map(a => a.textContent!.trim());
  const editButton = () => el().querySelector('.profile-actions button') as HTMLButtonElement | null;

  it('renders inside the host block with avatar, registration and post counts', () => {
    create();

    const host = el().querySelector('.user-minimal-info')!;
    expect(host.querySelector('.user-avatar img')!.getAttribute('src')).toBe('/avatars/kate.png');
    expect(host.textContent).toContain('Kate');
    expect(host.textContent).toContain('1 Jan 2026');
    expect(host.textContent).toContain('12');
    expect(host.querySelector('.status-badge')).toBeNull();
  });

  it('marks an archived user', () => {
    create({ user_status: 1 });
    expect(el().querySelector('.status-badge.status-inactive')).not.toBeNull();
  });

  it('shows the balance with a transactions link only when currency is on', () => {
    create({ currency_amount: 40 });
    expect(el().textContent).not.toContain('Gold');

    currencyActive = true;
    create({ currency_amount: 40 });
    expect(el().textContent).toContain('Gold: 40');
    expect(el().querySelector('a[href="/profile/5/transactions"]')).not.toBeNull();
  });

  it('shows the owner links only on the user\'s own summary', () => {
    create();
    expect(links()).toEqual(['Posts']);

    create({}, true);
    expect(links()).toEqual(['Posts', 'Add a mask', 'Settings', 'Subscriptions', 'My playlists', 'Migrations']);
  });

  it('emits editUser from the Edit user button when allowed', () => {
    create();
    expect(editButton()).toBeNull();

    create({ can_edit_user_data: true });
    editButton()!.click();
    expect(fixture.componentInstance.edits).toBe(1);
  });
});
