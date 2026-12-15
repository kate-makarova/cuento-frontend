import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HttpParams } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { FactionTopicsBlockComponent } from './faction-topics-block.component';
import { ApiService } from '../../services/api.service';
import { FactionTopic, FactionTopicPage } from '../../models/FactionTopic';

describe('FactionTopicsBlockComponent', () => {
  let fixture: ComponentFixture<FactionTopicsBlockComponent>;
  let pages: FactionTopicPage[];
  let listRequests: { endpoint: string; params?: HttpParams }[];
  let candidates: FactionTopic[];
  let candidateRequests: string[];
  let posts: string[];
  let postError: unknown;

  const rules: FactionTopic = { id: 1, name: 'Rules', type: 0, subforum_id: 3, subforum_name: 'Off-topic' };
  const history: FactionTopic = { id: 2, name: 'History', type: 4, subforum_id: 3, subforum_name: 'Off-topic' };

  beforeEach(() => {
    pages = [];
    listRequests = [];
    candidates = [];
    candidateRequests = [];
    posts = [];
    postError = null;
    const api = {
      get: (endpoint: string, params?: HttpParams) => {
        if (endpoint.includes('/topic-candidates/')) {
          candidateRequests.push(endpoint);
          return of(candidates);
        }
        listRequests.push({ endpoint, params });
        return of(pages.shift() ?? { topics: [], has_more: false });
      },
      post: (endpoint: string) => {
        posts.push(endpoint);
        return postError ? throwError(() => postError) : of({});
      },
    };
    TestBed.configureTestingModule({
      imports: [FactionTopicsBlockComponent],
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
    });
  });

  function create(canEdit: boolean) {
    fixture = TestBed.createComponent(FactionTopicsBlockComponent);
    fixture.componentRef.setInput('factionId', 8);
    fixture.componentRef.setInput('canEdit', canEdit);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const rowTexts = () => Array.from(el().querySelectorAll('.faction-topics-items li')).map(li => li.textContent!.replace(/\s+/g, ' ').trim());

  it('lists the linked topics with links and their type', () => {
    pages.push({ topics: [history, rules], has_more: false });
    create(false);

    expect(listRequests[0].endpoint).toBe('faction/8/topics');
    expect(rowTexts()).toEqual(['History Lore', 'Rules General']);
    expect(el().querySelector('.faction-topics-items a')!.getAttribute('href')).toBe('/viewtopic/2');
    expect(el().querySelector('.faction-topics-empty')).toBeNull();
  });

  it('says when there are no topics', () => {
    create(false);
    expect(el().querySelector('.faction-topics-empty')).not.toBeNull();
  });

  it('hides the add box and remove buttons from those who cannot edit', () => {
    pages.push({ topics: [rules], has_more: false });
    create(false);
    expect(el().querySelector('.faction-topics-add')).toBeNull();
    expect(el().querySelector('.faction-topic-remove')).toBeNull();
  });

  it('pages through the topics', () => {
    pages.push({ topics: [history], has_more: true }, { topics: [rules], has_more: false });
    create(false);

    (el().querySelector('.faction-topics-load-more') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(listRequests[1].params!.get('page')).toBe('2');
    expect(rowTexts()).toEqual(['History Lore', 'Rules General']);
    expect(el().querySelector('.faction-topics-load-more')).toBeNull();
  });

  it('searches after typing and links the chosen topic', fakeAsync(() => {
    create(true);
    candidates = [rules];
    const input = el().querySelector('.faction-topics-add input') as HTMLInputElement;
    input.value = 'Rul';
    input.dispatchEvent(new Event('input'));
    tick(250);
    fixture.detectChanges();

    expect(candidateRequests).toEqual(['faction/8/topic-candidates/Rul']);
    const suggestion = el().querySelector('.autocomplete-list li') as HTMLElement;
    expect(suggestion.textContent).toContain('Off-topic');

    pages.push({ topics: [rules], has_more: false });
    suggestion.click();
    fixture.detectChanges();

    expect(posts).toEqual(['faction/8/topics/add']);
    expect(el().querySelector('.autocomplete-list')).toBeNull();
    expect(rowTexts()[0]).toContain('Rules');
  }));

  it('does not search for a blank term', fakeAsync(() => {
    create(true);
    const input = el().querySelector('.faction-topics-add input') as HTMLInputElement;
    input.value = '   ';
    input.dispatchEvent(new Event('input'));
    tick(250);
    expect(candidateRequests).toEqual([]);
  }));

  it('removes a topic', () => {
    pages.push({ topics: [history, rules], has_more: false });
    create(true);

    (el().querySelectorAll('.faction-topic-remove')[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(posts).toEqual(['faction/8/topics/delete/1']);
    expect(rowTexts()).toEqual(['History Lore ×']);
  });

  it('shows the server message when a change fails', () => {
    pages.push({ topics: [rules], has_more: false });
    create(true);
    postError = { error: { error: 'You cannot read this topic.' } };

    (el().querySelector('.faction-topic-remove') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(el().querySelector('.faction-topics-error')!.textContent).toContain('You cannot read this topic.');
    expect(rowTexts().length).toBe(1);
  });
});
