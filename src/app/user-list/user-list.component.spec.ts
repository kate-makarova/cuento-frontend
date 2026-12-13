import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpParams } from '@angular/common/http';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';
import { UserListComponent } from './user-list.component';
import { ApiService } from '../services/api.service';
import { UserListItem } from '../models/User';

function user(id: number, username: string, user_status: number): UserListItem {
  return { id, username, user_status, characters: [] };
}

const ACTIVE = [user(2, 'alice', 0), user(3, 'bob', 0)];
const WITH_ARCHIVED = [user(2, 'alice', 0), user(4, 'banned', 1), user(3, 'bob', 0)];

describe('UserListComponent', () => {
  let fixture: ComponentFixture<UserListComponent>;
  let api: jasmine.SpyObj<ApiService>;

  const shownUsernames = () =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody a')).map(a => a.textContent?.trim());
  const checkbox = () => (fixture.nativeElement as HTMLElement).querySelector('input[type="checkbox"]') as HTMLInputElement;

  beforeEach(async () => {
    api = jasmine.createSpyObj('ApiService', ['get']);
    api.get.and.callFake(((_: string, params?: HttpParams) =>
      of(params?.get('include_archived') === 'true' ? WITH_ARCHIVED : ACTIVE)) as any);

    await TestBed.configureTestingModule({
      imports: [UserListComponent, RouterTestingModule],
      providers: [{ provide: ApiService, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
  });

  it('shows only active users by default', () => {
    expect(checkbox().checked).toBeFalse();
    expect(shownUsernames()).toEqual(['alice', 'bob']);
  });

  it('shows archived and banned users when the checkbox is ticked', () => {
    checkbox().click();
    fixture.detectChanges();

    expect(checkbox().checked).toBeTrue();
    expect(shownUsernames()).toEqual(['alice', 'banned', 'bob']);
  });

  it('hides them again when the checkbox is unticked', () => {
    checkbox().click();
    fixture.detectChanges();
    checkbox().click();
    fixture.detectChanges();

    expect(shownUsernames()).toEqual(['alice', 'bob']);
  });

  it('shows the empty message when there are no users', () => {
    api.get.and.returnValue(of([]));
    checkbox().click();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('tbody td')?.textContent).toContain('No users found.');
  });
});
