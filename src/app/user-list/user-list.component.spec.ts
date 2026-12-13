import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpParams } from '@angular/common/http';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';
import { UserListComponent } from './user-list.component';
import { ApiService } from '../services/api.service';
import { UserListItem } from '../models/User';

function user(id: number, username: string, user_status: number, characters: string[] = []): UserListItem {
  return { id, username, user_status, characters: characters.map((name, i) => ({ id: id * 10 + i, name, avatar: null })) };
}

const ACTIVE = [user(2, 'alice', 0, ['Aria']), user(3, 'bob', 0)];
const WITH_ARCHIVED = [user(2, 'alice', 0, ['Aria']), user(4, 'banned', 1, ['Bane']), user(3, 'bob', 0), user(5, 'gone', 1)];

describe('UserListComponent', () => {
  let fixture: ComponentFixture<UserListComponent>;
  let api: jasmine.SpyObj<ApiService>;

  const shownUsernames = () =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody a[href^="/profile"]')).map(a => a.textContent?.trim());
  const checkboxes = () => (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
  const checkbox = () => checkboxes()[0];
  const charactersCheckbox = () => checkboxes()[1];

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
    expect(shownUsernames()).toEqual(['alice', 'banned', 'bob', 'gone']);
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

  it('shows users with and without characters by default', () => {
    expect(charactersCheckbox().checked).toBeFalse();
    expect(shownUsernames()).toEqual(['alice', 'bob']);
  });

  it('hides users without active characters when the characters checkbox is ticked, without reloading', () => {
    const callsBefore = api.get.calls.count();
    charactersCheckbox().click();
    fixture.detectChanges();

    expect(charactersCheckbox().checked).toBeTrue();
    expect(shownUsernames()).toEqual(['alice']);
    expect(api.get.calls.count()).toBe(callsBefore);
  });

  it('shows them again when the characters checkbox is unticked', () => {
    charactersCheckbox().click();
    fixture.detectChanges();
    charactersCheckbox().click();
    fixture.detectChanges();

    expect(shownUsernames()).toEqual(['alice', 'bob']);
  });

  it('combines with the archived checkbox', () => {
    checkbox().click();
    charactersCheckbox().click();
    fixture.detectChanges();

    expect(shownUsernames()).toEqual(['alice', 'banned']);
  });

  it('shows the empty message when no user has an active character', () => {
    api.get.and.returnValue(of([user(3, 'bob', 0)]));
    checkbox().click();
    charactersCheckbox().click();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('tbody td')?.textContent).toContain('No users found.');
  });
});
