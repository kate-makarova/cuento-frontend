import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ActiveUsersComponent } from './active-users.component';
import { ApiService } from '../services/api.service';
import { ActiveUserInfo } from '../models/event';

describe('ActiveUsersComponent', () => {
  const entry = (overrides: Partial<ActiveUserInfo>): ActiveUserInfo => ({
    user_id: 0, username: '#a1b2c3', is_guest: true, current_page_type: 'index',
    current_page_id: null, current_page_name: null, last_active: '12:00', ...overrides,
  });

  function render(users: ActiveUserInfo[]): HTMLElement[] {
    TestBed.configureTestingModule({
      imports: [ActiveUsersComponent],
      providers: [provideRouter([]), { provide: ApiService, useValue: { get: () => of(users) } }],
    });
    const fixture = TestBed.createComponent(ActiveUsersComponent);
    fixture.detectChanges();
    return Array.from(fixture.nativeElement.querySelectorAll('li.active-user'));
  }

  const text = (el: HTMLElement) => el.textContent!.replace(/\s+/g, ' ').trim();

  it('labels a named bot guest', () => {
    const [li] = render([entry({ is_bot: true, bot_name: 'Google' })]);
    expect(text(li)).toContain('[Bot Google] Guest #a1b2c3');
  });

  it('labels an unnamed bot guest', () => {
    const [li] = render([entry({ is_bot: true })]);
    expect(text(li)).toContain('[Bot] Guest #a1b2c3');
  });

  it('shows no bot label for a human guest', () => {
    const [li] = render([entry({})]);
    expect(li.querySelector('.bot-label')).toBeNull();
    expect(text(li)).toContain('Guest #a1b2c3');
  });

  it('shows no bot label for a logged-in user', () => {
    const [li] = render([entry({ user_id: 5, username: 'alice', is_guest: false })]);
    expect(li.querySelector('.bot-label')).toBeNull();
    expect(text(li)).toContain('User alice');
  });
});
