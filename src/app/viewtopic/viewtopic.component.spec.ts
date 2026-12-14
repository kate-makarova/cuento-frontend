import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ViewtopicComponent } from './viewtopic.component';
import { TopicService } from '../services/topic.service';
import { ForumService } from '../services/forum.service';
import { CharacterService } from '../services/character.service';
import { AuthService } from '../services/auth.service';
import { PlaylistService } from '../services/playlist.service';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject, EMPTY } from 'rxjs';
import { signal, WritableSignal, ChangeDetectionStrategy } from '@angular/core';
import { Topic, TopicType, TopicStatus } from '../models/Topic';
import { Post } from '../models/Post';
import { CommonModule } from '@angular/common';
import { RouterTestingModule } from '@angular/router/testing';
import { Component, Input, Output, EventEmitter } from '@angular/core';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ApiService } from '../services/api.service';
import { By } from '@angular/platform-browser';
import { EpisodeCreateComponent } from '../episode-create/episode-create.component';
import { CharacterCreateComponent } from '../character-create/character-create.component';
import { EntityAccessComponent } from '../components/entity-access/entity-access.component';

@Component({
  selector: 'app-episode-create',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '',
  providers: [{ provide: EpisodeCreateComponent, useExisting: MockEpisodeCreateComponent }]
})
class MockEpisodeCreateComponent {
  confirmLeave = jasmine.createSpy('confirmLeave').and.resolveTo(false);
  @Input() initialData: any;
  @Output() formSubmit = new EventEmitter<any>();
  @Output() cancel = new EventEmitter<void>();
  @Input() canDelete = false;
  @Output() deleteTopic = new EventEmitter<void>();
}

@Component({
  selector: 'app-character-create',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: ''
})
class MockCharacterCreateComponent {
  @Input() initialData: any;
  @Output() formSubmit = new EventEmitter<any>();
  @Output() cancel = new EventEmitter<void>();
  @Input() canDelete = false;
  @Output() deleteTopic = new EventEmitter<void>();
}

@Component({
  selector: 'app-entity-access',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: ''
})
class MockEntityAccessComponent {
  @Input() entityType = '';
  @Input() entityId = 0;
}

describe('ViewtopicComponent', () => {
  let component: ViewtopicComponent;
  let fixture: ComponentFixture<ViewtopicComponent>;
  let topicServiceSpy: jasmine.SpyObj<TopicService>;
  let forumServiceSpy: jasmine.SpyObj<ForumService>;
  let characterServiceSpy: jasmine.SpyObj<CharacterService>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;

  let topicSignal: WritableSignal<Topic>;
  let postsSignal: WritableSignal<Post[]>;
  let currentPageSignal: WritableSignal<{page: number, topicId: number}>;

  // Initial topic has ID 0 to trigger loadTopic when route param is 1
  const mockTopic: Topic = {
    id: 0,
    name: 'Test Topic',
    subforum_id: 1,
    date_created: '2023-01-01',
    date_last_post: '2023-01-02',
    date_last_post_localized: null,
    author_user_id: 1,
    author_username: 'User1',
    post_number: 20,
    last_post_author_user_id: 1,
    last_post_author_username: 'User1',
    type: TopicType.general,
    status: TopicStatus.active,
    episode: null,
    character: null,
    wanted_character: null,
    can_edit: true
  };

  const mockPosts: Post[] = [
    { id: 1, topic_id: 1, user_profile: { user_id: 1, user_name: 'User1', avatar: '', total_posts: 0, total_general_posts: 0 }, use_character_profile: false, character_profile: null, content: 'Post 1', content_html: 'Post 1', date_created: '2023-01-01', date_created_localized: '2023-01-01', author_user_id: 1, author_user_name: 'User1', can_edit: true },
    { id: 2, topic_id: 1, user_profile: { user_id: 2, user_name: 'User2', avatar: '', total_posts: 0, total_general_posts: 0 }, use_character_profile: false, character_profile: null, content: 'Post 2', content_html: 'Post 2', date_created: '2023-01-02', date_created_localized: '2023-01-02', author_user_id: 2, author_user_name: 'User2', can_edit: false }
  ];

  beforeEach(async () => {
    topicSignal = signal(mockTopic);
    postsSignal = signal(mockPosts);
    currentPageSignal = signal({ page: 1, topicId: 1 });

    topicServiceSpy = jasmine.createSpyObj('TopicService', ['loadTopic', 'loadPosts', 'createPost', 'updatePost', 'updateLocalPost', 'updateTopic', 'updateLocalTopic', 'clear', 'removeLocalPost', 'deleteTopic'], {
      topic: topicSignal,
      posts: postsSignal,
      currentPage: currentPageSignal,
      wsNewPosts: signal([]),
      ownPostAdded$: new Subject<{ postId: number; page: number }>(),
      pageLoaded$: new Subject<{ page: number; topicId: number }>()
    });
    forumServiceSpy = jasmine.createSpyObj('ForumService', ['loadSubforum'], {
      subforum: signal(null)
    });
    characterServiceSpy = jasmine.createSpyObj('CharacterService', ['loadUserCharacterProfilesForTopic', 'loadUserCharacterProfiles', 'loadShortCharacterList', 'clearUserCharacterProfiles'], {
      userCharacterProfiles: signal([])
    });
    authServiceSpy = jasmine.createSpyObj('AuthService', ['hasPermission'], {
      currentUser: signal({ id: 1, username: 'User1', avatar: '', roles: [] }),
      isAdmin: signal(false),
      isAuthenticated: signal(true)
    });
    authServiceSpy.hasPermission.and.returnValue(false);

    await TestBed.configureTestingModule({
      imports: [ViewtopicComponent, CommonModule, RouterTestingModule, HttpClientTestingModule],
      providers: [
        { provide: TopicService, useValue: topicServiceSpy },
        { provide: ForumService, useValue: forumServiceSpy },
        { provide: CharacterService, useValue: characterServiceSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: PlaylistService, useValue: { associations: () => of({ approved: [], pending: [], can_attach: false }) } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of({ get: (key: string) => (key === 'id' ? '1' : null) }),
            queryParamMap: of({ get: (key: string) => (key === 'page' ? '1' : null) }),
            snapshot: { queryParamMap: { get: () => null } } // Mock snapshot
          }
        }
      ]
    })
    .overrideComponent(ViewtopicComponent, {
      remove: { imports: [EpisodeCreateComponent, CharacterCreateComponent, EntityAccessComponent] },
      add: { imports: [MockEpisodeCreateComponent, MockCharacterCreateComponent, MockEntityAccessComponent] }
    })
    .compileComponents();

    fixture = TestBed.createComponent(ViewtopicComponent);
    component = fixture.componentInstance;

    topicServiceSpy.loadTopic.and.returnValue(EMPTY);
    characterServiceSpy.loadUserCharacterProfilesForTopic.and.returnValue(EMPTY);

    // Set inputs manually since we are not running a real router navigation
    fixture.componentRef.setInput('id', 1);
    fixture.componentRef.setInput('page', 1);

    fixture.detectChanges();

    // Simulate topic loaded: id must match input to make isTopicLoading() false
    topicSignal.set({ ...mockTopic, id: 1 });
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load topic and posts on init', () => {
    expect(topicServiceSpy.loadTopic).toHaveBeenCalledWith(1);
    expect(topicServiceSpy.loadPosts).toHaveBeenCalledWith(1, 1, undefined);
  });

  it('should display topic title', () => {
    // We need to update the signal to reflect the loaded topic for the template to render it
    topicSignal.set({ ...mockTopic, id: 1 });
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Test Topic');
  });

  it('should display posts', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const posts = compiled.querySelectorAll('.post');
    expect(posts.length).toBe(2);
  });

  it('should show edit link for editable post', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const posts = compiled.querySelectorAll('.post');
    const firstPostLinks = posts[0].querySelector('.post-links');
    expect(firstPostLinks?.textContent).toContain('Edit');
  });

  it('should not show edit link for non-editable post', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const posts = compiled.querySelectorAll('.post');
    const secondPostLinks = posts[1].querySelector('.post-links');
    expect(secondPostLinks?.textContent).not.toContain('Edit');
  });

  it('should show edit link for topic header when can_edit is true', () => {
    topicSignal.set({ ...mockTopic, id: 1, can_edit: true });
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const headerEdit = compiled.querySelector('.main-header a.topic-edit');
    expect(headerEdit?.textContent?.trim()).toContain('Edit');
  });

  describe('delete topic', () => {
    const root = () => fixture.nativeElement as HTMLElement;
    const formDeleteButton = () => root().querySelector('form button.topic-delete') as HTMLElement | null;
    const modal = () => root().querySelector('.modal-overlay h2');
    const openEditForm = (topic: Partial<Topic>) => {
      topicSignal.set({ ...mockTopic, id: 1, subforum_id: 7, ...topic });
      fixture.detectChanges();
      component.editTopic(new Event('click'));
      fixture.detectChanges();
    };

    it('has no delete link in the topic header', () => {
      topicSignal.set({ ...mockTopic, id: 1, can_delete: true });
      fixture.detectChanges();
      expect(root().querySelector('.main-header .topic-delete')).toBeNull();
    });

    it('shows Delete next to Deactivate in the general topic edit form', () => {
      openEditForm({ can_delete: true });
      const button = formDeleteButton();
      expect(button?.textContent?.trim()).toBe('Delete');
      expect(button?.previousElementSibling?.textContent?.trim()).toBe('Deactivate');
    });

    it('hides Delete in the edit form when can_delete is false', () => {
      openEditForm({ can_delete: false });
      expect(formDeleteButton()).toBeNull();
    });

    it('shows Delete in the lore topic edit form', () => {
      openEditForm({ type: TopicType.lore, can_delete: true });
      expect(formDeleteButton()?.textContent?.trim()).toBe('Delete');
    });

    it('passes canDelete to the scene edit form and opens the dialog on its deleteTopic event', () => {
      openEditForm({ type: TopicType.episode, episode: {} as any, can_delete: true });
      const episodeForm = fixture.debugElement.query(By.directive(MockEpisodeCreateComponent)).componentInstance as MockEpisodeCreateComponent;
      expect(episodeForm.canDelete).toBeTrue();

      episodeForm.deleteTopic.emit();
      fixture.detectChanges();
      expect(modal()?.textContent).toContain('Delete topic?');
    });

    it('asks the scene edit form before leaving the page', async () => {
      openEditForm({ type: TopicType.episode, episode: {} as any });
      const episodeForm = fixture.debugElement.query(By.directive(MockEpisodeCreateComponent)).componentInstance as MockEpisodeCreateComponent;
      expect(await component.confirmLeave()).toBeFalse();
      expect(episodeForm.confirmLeave).toHaveBeenCalledTimes(1);
    });

    it('leaves without asking when the scene is not being edited', async () => {
      topicSignal.set({ ...mockTopic, id: 1, type: TopicType.episode, episode: {} as any });
      fixture.detectChanges();
      expect(await component.confirmLeave()).toBeTrue();
    });

    it('passes canDelete to the character sheet edit form', () => {
      openEditForm({ type: TopicType.character, character: {} as any, can_delete: false });
      const characterForm = fixture.debugElement.query(By.directive(MockCharacterCreateComponent)).componentInstance as MockCharacterCreateComponent;
      expect(characterForm.canDelete).toBeFalse();
    });

    it('asks for confirmation before deleting', () => {
      openEditForm({ can_delete: true });
      formDeleteButton()!.click();
      fixture.detectChanges();
      expect(modal()?.textContent).toContain('Delete topic?');
      expect(topicServiceSpy.deleteTopic).not.toHaveBeenCalled();
    });

    it('deletes the topic and opens its subforum on confirm', () => {
      const router = TestBed.inject(Router);
      const navigate = spyOn(router, 'navigate').and.resolveTo(true);
      topicServiceSpy.deleteTopic.and.returnValue(of({ subforum_id: 7 }));

      openEditForm({ can_delete: true });
      formDeleteButton()!.click();
      fixture.detectChanges();
      (root().querySelector('.modal-overlay button.btn-deactivate') as HTMLElement).click();
      fixture.detectChanges();

      expect(topicServiceSpy.deleteTopic).toHaveBeenCalledWith(1);
      expect(navigate).toHaveBeenCalledWith(['/viewforum', 7]);
      expect(modal()).toBeNull();
    });

    it('closes the dialog without deleting on cancel', () => {
      openEditForm({ can_delete: true });
      formDeleteButton()!.click();
      fixture.detectChanges();
      (root().querySelectorAll('.modal-overlay button')[1] as HTMLElement).click();
      fixture.detectChanges();

      expect(modal()).toBeNull();
      expect(topicServiceSpy.deleteTopic).not.toHaveBeenCalled();
    });
  });

  describe('entity access panel', () => {
    const panel = () => fixture.debugElement.query(By.directive(MockEntityAccessComponent));
    const showCharacterTopic = (canManageAccess: boolean) => {
      topicSignal.set({
        ...mockTopic, id: 1, type: TopicType.character, character: {} as any, can_edit: true,
        entity_access: { entity_type: 'character', entity_id: 42, can_manage_access: canManageAccess },
      });
      fixture.detectChanges();
    };

    it('shows the panel for the entity behind the topic when the viewer may manage access', () => {
      showCharacterTopic(true);
      const access = panel().componentInstance as MockEntityAccessComponent;
      expect(access.entityType).toBe('character');
      expect(access.entityId).toBe(42);
      expect(fixture.nativeElement.querySelector('.main-header .topic-title-actions app-entity-access')).not.toBeNull();
    });

    it('hides the panel when the viewer may not manage access', () => {
      showCharacterTopic(false);
      expect(panel()).toBeNull();
    });

    it('hides the panel on a topic without an entity', () => {
      expect(panel()).toBeNull();
    });

    it('hides the panel while the topic is being edited', () => {
      showCharacterTopic(true);
      component.editTopic(new Event('click'));
      fixture.detectChanges();
      expect(panel()).toBeNull();
    });
  });

  it('should toggle edit mode for topic', () => {
    component.editTopic(new Event('click'));
    expect(component.editingTopic()).toBeTrue();

    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const input = compiled.querySelector('input[name="title"]');
    expect(input).toBeTruthy();
  });

  it('should calculate total pages correctly', () => {
    // 20 posts, 15 per page -> 2 pages
    expect(component.totalPages()).toBe(2);
  });

  it('should show pagination when pages > 1', () => {
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const pagination = compiled.querySelector('.pagelink');
    expect(pagination?.textContent).toContain('Pages');
  });

  describe('scroll on page load', () => {
    let pageLoaded$: Subject<{ page: number; topicId: number }>;
    let scrollSpy: jasmine.Spy;

    beforeEach(() => {
      pageLoaded$ = topicServiceSpy.pageLoaded$ as Subject<{ page: number; topicId: number }>;
      scrollSpy = spyOn(Element.prototype, 'scrollIntoView');
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    });

    it('keeps the scroll position when the same page is reloaded', fakeAsync(() => {
      pageLoaded$.next({ page: 1, topicId: 1 });
      tick();
      scrollSpy.calls.reset();

      pageLoaded$.next({ page: 1, topicId: 1 });
      tick();

      expect(scrollSpy).not.toHaveBeenCalled();
    }));

    it('scrolls to the requested post when loading by post_id', fakeAsync(() => {
      pageLoaded$.next({ page: 1, topicId: 1 });
      tick();
      scrollSpy.calls.reset();

      fixture.componentRef.setInput('post_id', 2);
      pageLoaded$.next({ page: 1, topicId: 1 });
      tick();

      expect(scrollSpy).toHaveBeenCalledTimes(1);
      expect((scrollSpy.calls.mostRecent().object as HTMLElement).id).toBe('2');
    }));

    it('scrolls to the current anchor post when a different page is loaded', fakeAsync(() => {
      pageLoaded$.next({ page: 1, topicId: 1 });
      tick();
      scrollSpy.calls.reset();

      pageLoaded$.next({ page: 2, topicId: 1 });
      tick();

      expect(scrollSpy).toHaveBeenCalledTimes(1);
    }));
  });

  describe('remove own reaction', () => {
    const removeButtons = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.reaction-chip')).map(
      chip => chip.querySelector('.reaction-remove-btn') !== null
    );

    beforeEach(() => {
      postsSignal.set([
        mockPosts[0],
        {
          ...mockPosts[1],
          reactions: [
            { reaction_id: 3, url: 'r3.png', number: 2, users: [{ id: 1, name: 'User1' }, { id: 2, name: 'User2' }] },
            { reaction_id: 4, url: 'r4.png', number: 1, users: [{ id: 3, name: 'User3' }] }
          ]
        }
      ]);
      fixture.detectChanges();
    });

    it('shows the remove button only on chips the current user reacted with', () => {
      expect(removeButtons()).toEqual([true, false]);
    });

    it('shows no remove button when signed out', () => {
      (authServiceSpy.currentUser as unknown as WritableSignal<unknown>).set(null);
      fixture.detectChanges();
      expect(removeButtons()).toEqual([false, false]);
    });

    it('sends the removal for that post and reaction', () => {
      const post = spyOn(TestBed.inject(ApiService), 'post').and.returnValue(of(undefined));
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.reaction-remove-btn')!.click();

      expect(post.calls.allArgs()).toEqual([['post-reaction/delete', { post_id: 2, reaction_id: 3 }]]);
    });
  });
});
