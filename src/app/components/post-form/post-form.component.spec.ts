import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { Subject, of } from 'rxjs';
import { PostFormComponent } from './post-form.component';
import { UserService } from '../../services/user.service';
import { AuthService } from '../../services/auth.service';
import { ImageService } from '../../services/image.service';
import { BoardService } from '../../services/board.service';
import { ApiService } from '../../services/api.service';

const HAIR_SPACE = ' ';

function makeUser(username: string) {
  return { id: 1, username, avatar: null };
}

describe('PostFormComponent', () => {
  let component: PostFormComponent;
  let fixture: ComponentFixture<PostFormComponent>;
  let textarea: HTMLTextAreaElement;

  const mockAuthService = { currentUser: () => ({ editor_type: 1 }) }; // 1 = bbcode
  const mockBoardService = { board: signal({ use_image_uploading: 'n' }) };
  const mockUserService = { searchUsers: () => of([]) };
  const mockImageService = {};

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PostFormComponent, HttpClientTestingModule],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        { provide: BoardService, useValue: mockBoardService },
        { provide: UserService, useValue: mockUserService },
        { provide: ImageService, useValue: mockImageService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PostFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    textarea = fixture.nativeElement.querySelector('textarea');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('mention autocomplete (bbcode mode)', () => {
    function setTextareaValue(value: string, cursorAt: number) {
      textarea.value = value;
      textarea.setSelectionRange(cursorAt, cursorAt);
    }

    function triggerInput() {
      textarea.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    it('inserts username + hair space after @, replacing the typed partial', () => {
      setTextareaValue('@kat', 4);
      triggerInput();

      component.selectMention(makeUser('katemakarova'));

      expect(textarea.value).toBe('@katemakarova' + HAIR_SPACE);
    });

    it('preserves the @ sign', () => {
      setTextareaValue('@v', 2);
      triggerInput();

      component.selectMention(makeUser('viper'));

      expect(textarea.value.startsWith('@')).toBeTrue();
    });

    it('replaces only the partial typed after @ when preceded by other text', () => {
      setTextareaValue('hello @kat', 10);
      triggerInput();

      component.selectMention(makeUser('katemakarova'));

      expect(textarea.value).toBe('hello @katemakarova' + HAIR_SPACE);
    });

    it('uses U+200A hair space (not regular space) as the trailing character', () => {
      setTextareaValue('@u', 2);
      triggerInput();

      component.selectMention(makeUser('user'));

      const inserted = textarea.value;
      const lastChar = inserted.codePointAt(inserted.length - 1);
      expect(lastChar).toBe(0x200A);
    });

    it('places cursor after the hair space', () => {
      setTextareaValue('@v', 2);
      triggerInput();

      component.selectMention(makeUser('viper'));

      const expected = ('@viper' + HAIR_SPACE).length;
      expect(textarea.selectionStart).toBe(expected);
      expect(textarea.selectionEnd).toBe(expected);
    });

    it('clears mention results after selection', () => {
      setTextareaValue('@v', 2);
      triggerInput();
      component.mentionResults = [makeUser('viper')];

      component.selectMention(makeUser('viper'));

      expect(component.mentionResults.length).toBe(0);
    });

    it('preserves text after cursor', () => {
      setTextareaValue('@kat world', 4);
      triggerInput();

      component.selectMention(makeUser('kate'));

      expect(textarea.value).toBe('@kate' + HAIR_SPACE + ' world');
    });
  });
});

describe('PostFormComponent draft autosave', () => {
  let component: PostFormComponent;
  let fixture: ComponentFixture<PostFormComponent>;
  let textarea: HTMLTextAreaElement;
  let requests: { endpoint: string; body: any; response: Subject<any> }[];

  const savedDraft = (id: number, draftId: string) => ({
    id, draft_id: draftId, is_manual: false, is_published: false, character_id: null, date_created: 'now',
  });

  function draftSaves() {
    return requests.filter(r => r.endpoint.startsWith('post-draft/create') || r.endpoint.startsWith('post-draft/update'));
  }

  function type(text: string) {
    textarea.value = text;
    textarea.dispatchEvent(new Event('input'));
  }

  beforeEach(async () => {
    requests = [];
    const respond = (endpoint: string, body?: any) => {
      if (endpoint.startsWith('post-draft/topic/')) return of([]);
      if (!endpoint.startsWith('post-draft/')) return of([]);
      const response = new Subject<any>();
      requests.push({ endpoint, body, response });
      return response;
    };
    const mockApiService = {
      get: (endpoint: string) => respond(endpoint),
      post: (endpoint: string, body: any) => respond(endpoint, body),
    };

    await TestBed.configureTestingModule({
      imports: [PostFormComponent, HttpClientTestingModule],
      providers: [
        { provide: AuthService, useValue: { currentUser: () => ({ editor_type: 1 }), isAuthenticated: () => true, authToken: () => null } },
        { provide: BoardService, useValue: { board: signal({ use_image_uploading: 'n' }) } },
        { provide: UserService, useValue: { searchUsers: () => of([]) } },
        { provide: ImageService, useValue: {} },
        { provide: ApiService, useValue: mockApiService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PostFormComponent);
    component = fixture.componentInstance;
    component.topicId = 7;
    fixture.detectChanges();
    textarea = fixture.nativeElement.querySelector('textarea');
  });

  it('sends the draft group id with the first autosave', fakeAsync(() => {
    type('Hello');
    tick(3000);

    expect(draftSaves().length).toBe(1);
    expect(draftSaves()[0].endpoint).toBe('post-draft/create');
    expect(draftSaves()[0].body.draft_id).toBe(component.currentDraftGroupId());
  }));

  it('cancelPendingAutosave drops a save that is still waiting for the debounce', fakeAsync(() => {
    type('Hello');
    tick(1000);

    component.cancelPendingAutosave();
    tick(5000);

    expect(draftSaves().length).toBe(0);
    expect(component.autosaveStatus()).toBe('idle');
  }));

  it('cancelPendingAutosave aborts a save already sent and ignores its response', fakeAsync(() => {
    type('Hello');
    tick(3000);
    const inFlight = draftSaves()[0].response;
    expect(inFlight.observed).toBeTrue();

    component.cancelPendingAutosave();
    inFlight.next(savedDraft(11, component.currentDraftGroupId()));

    expect(inFlight.observed).toBeFalse();
    expect(component.drafts().length).toBe(0);
    expect(component.autosaveStatus()).toBe('idle');
  }));

  it('starts a new draft group when the backend answers 409', fakeAsync(() => {
    type('Hello');
    tick(3000);
    const publishedGroup = component.currentDraftGroupId();

    draftSaves()[0].response.error({ status: 409 });
    expect(component.autosaveStatus()).toBe('idle');

    type('Hello again');
    tick(3000);

    expect(component.currentDraftGroupId()).not.toBe(publishedGroup);
    expect(draftSaves()[1].endpoint).toBe('post-draft/create');
    expect(draftSaves()[1].body.draft_id).toBe(component.currentDraftGroupId());
  }));

  it('starts a new draft group after a post was created from the current one', fakeAsync(() => {
    type('Hello');
    tick(3000);
    const sentGroup = component.currentDraftGroupId();
    draftSaves()[0].response.next(savedDraft(11, sentGroup));
    tick(3000);

    component.reloadDrafts();
    type('Next post');
    tick(3000);

    const next = draftSaves()[1];
    expect(next.endpoint).toBe('post-draft/create');
    expect(next.body.draft_id).not.toBe(sentGroup);
  }));
});
