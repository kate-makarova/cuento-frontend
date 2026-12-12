import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { UserEditModalComponent, buildUserDataUpdate, EditableUserData } from './user-edit-modal.component';
import { ApiService } from '../../services/api.service';
import { UserDataUpdate } from '../../models/User';

describe('buildUserDataUpdate', () => {
  const original: EditableUserData = { username: 'Kate', avatar: 'https://example.com/a.png', signature: 'sig' };
  const cases: { name: string; original: EditableUserData; current: EditableUserData; want: UserDataUpdate }[] = [
    { name: 'nothing changed', original, current: { ...original }, want: {} },
    { name: 'only whitespace around the username', original, current: { ...original, username: '  Kate ' }, want: {} },
    { name: 'new username is trimmed', original, current: { ...original, username: ' Katya ' }, want: { username: 'Katya' } },
    { name: 'new avatar', original, current: { ...original, avatar: 'https://example.com/b.png' }, want: { avatar: 'https://example.com/b.png' } },
    { name: 'emptied signature is cleared', original, current: { ...original, signature: '' }, want: { signature: null } },
    { name: 'empty signature that was already empty', original: { ...original, signature: null }, current: { ...original, signature: '' }, want: {} },
  ];
  for (const c of cases) {
    it(c.name, () => {
      expect(buildUserDataUpdate(c.original, c.current)).toEqual(c.want);
    });
  }
});

describe('UserEditModalComponent', () => {
  let fixture: ComponentFixture<UserEditModalComponent>;
  let api: jasmine.SpyObj<ApiService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post']);
    api.get.and.callFake(((url: string) => url === 'user/profile/5'
      ? of({ user_id: 5, username: 'Kate', avatar: 'https://example.com/a.png', signature: 'old sig' })
      : of([])) as any);
    api.post.and.returnValue(of({ message: 'ok' }) as any);

    await TestBed.configureTestingModule({
      imports: [UserEditModalComponent],
      providers: [{ provide: ApiService, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(UserEditModalComponent);
    fixture.componentRef.setInput('userId', 5);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const updateCalls = () => api.post.calls.all().filter(c => c.args[0] === 'user/update/5');

  function type(selector: string, value: string) {
    const input = el().querySelector(selector) as HTMLInputElement | HTMLTextAreaElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit() {
    (el().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('prefills the username and signature', () => {
    expect(el().querySelector('h2')!.textContent).toContain('Kate');
    expect((el().querySelector('#user-edit-username') as HTMLInputElement).value).toBe('Kate');
    expect((el().querySelector('#user-edit-signature') as HTMLTextAreaElement).value).toBe('old sig');
  });

  it('sends only the changed fields and reports them', () => {
    const saved = jasmine.createSpy('saved');
    fixture.componentInstance.saved.subscribe(saved);

    type('#user-edit-signature', 'new sig');
    submit();

    expect(updateCalls().length).toBe(1);
    expect(updateCalls()[0].args[1]).toEqual({ signature: 'new sig' });
    expect(saved).toHaveBeenCalledWith({ signature: 'new sig' });
  });

  it('closes without a request when nothing changed', () => {
    const closed = jasmine.createSpy('closed');
    fixture.componentInstance.closed.subscribe(closed);

    submit();

    expect(updateCalls().length).toBe(0);
    expect(closed).toHaveBeenCalled();
  });

  it('shows the backend message when saving fails', () => {
    api.post.and.returnValue(throwError(() => ({ status: 409, error: { error: 'This username is already taken.' } })) as any);

    type('#user-edit-username', 'member');
    submit();

    expect(el().querySelector('.save-error')!.textContent!.trim()).toBe('This username is already taken.');
  });
});
