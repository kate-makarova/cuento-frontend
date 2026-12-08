import {inject, Injectable, signal} from '@angular/core';
import {Topic, TopicStatus, TopicType, CreateTopicRequest} from '../models/Topic';
import {ApiService} from './api.service';
import {Post} from '../models/Post';
import {NotificationService} from './notification.service';
import {AuthService} from './auth.service';
import {Router} from '@angular/router';
import {BoardService} from './board.service';
import { Subject, switchMap, map } from 'rxjs';

interface PostsResponse {
  page: number;
  posts: Post[];
}



@Injectable({ providedIn: 'root' })
export class TopicService {
  private apiService = inject(ApiService);
  private notificationService = inject(NotificationService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private boardService = inject(BoardService);

  private topicSignal = signal<Topic>({
    id: 0,
    name: '',
    subforum_id: 0,
    date_created: '',
    date_last_post: '',
    author_user_id: 0,
    author_username: '',
    post_number: 0,
    last_post_author_user_id: null,
    last_post_author_username: null,
    date_last_post_localized: null,
    type: TopicType.general,
    status: TopicStatus.active,
    episode: null,
    character: null,
    wanted_character: null
  });
  readonly topic = this.topicSignal.asReadonly();

  private postsSignal = signal<Post[]>([]);
  readonly posts = this.postsSignal.asReadonly();

  private wsNewPostsSignal = signal<{ post: Post; page: number }[]>([]);
  readonly wsNewPosts = this.wsNewPostsSignal.asReadonly();

  private pageLoadedSubject = new Subject<{page: number, topicId: number}>();
  public pageLoaded$ = this.pageLoadedSubject.asObservable();

  private ownPostAddedSubject = new Subject<{ postId: number; page: number }>();
  public ownPostAdded$ = this.ownPostAddedSubject.asObservable();

  private loadPostsSubject = new Subject<{topicId: number, page: number, postId?: number}>();

  readonly singlePostSignal = signal<Post | null>(null);
  readonly singlePost = this.singlePostSignal.asReadonly();

  constructor() {
    this.loadPostsSubject.pipe(
      switchMap(({ topicId, page, postId }) => {
        let url = `topic-posts/${topicId}?page=${page}`;
        if (postId) {
          url = `topic-posts/${topicId}?post_id=${postId}`;
        }
        return this.apiService.get<PostsResponse>(url).pipe(
          map(data => ({ data, topicId }))
        );
      })
    ).subscribe({
      next: ({ data, topicId }) => {
        if (data && data.posts) {
          this.postsSignal.set(data.posts);
          this.wsNewPostsSignal.set([]);
          this.pageLoadedSubject.next({ page: data.page, topicId });
          if (data.posts.length > 0) {
            const postIds = data.posts.map((p: Post) => p.id);
            const maxPostId = Math.max(...postIds);
            this.notificationService.sendMessage({ type: 'topic_view', topic_id: topicId, post_id: maxPostId });
            this.notificationService.checkPostIds(postIds);
            this.notificationService.checkTopicId(topicId);
            this.notificationService.checkMentionsByTopicId(topicId);
            this.notificationService.checkReactionsByPostIds(postIds);
            this.notificationService.checkReactionsByTopicId(topicId);
          } else {
            this.notificationService.sendMessage({ type: 'topic_view', topic_id: topicId, post_id: 0 });
          }
        } else {
          this.postsSignal.set([]);
        }
      },
      error: (err) => console.error('Failed to load posts', err)
    });

    this.notificationService.wsConnected$.subscribe(() => {
      const topicId = this.topic().id;
      const posts = this.postsSignal();
      if (topicId && posts.length > 0) {
        const maxPostId = Math.max(...posts.map(p => p.id));
        this.notificationService.sendMessage({ type: 'topic_view', topic_id: topicId, post_id: maxPostId });
      }
    });

    this.notificationService.postCreated$.subscribe(event => {
      const currentTopicId = this.topic().id;
      if (event.data.topic_id == currentTopicId) {
        this.handleNewPost(event.data, event.total_posts);
      }
    });

    this.notificationService.postUpdated$.subscribe(event => {
      const currentTopicId = this.topic().id;
      if (event.data.topic_id == currentTopicId) {
        this.updateLocalPost(event.data);
      }
    });

    this.notificationService.reactionCreated$.subscribe(event => {
      const { post_id, reaction_id, url, user_id, user_name } = event.data;

      const applyReaction = (reactions: Post['reactions']): Post['reactions'] => {
        const existing = (reactions ?? []).find(r => r.reaction_id === reaction_id);
        if (existing) {
          return (reactions ?? []).map(r =>
            r.reaction_id === reaction_id
              ? { ...r, number: r.number + 1, users: [...r.users, { id: user_id, name: user_name }] }
              : r
          );
        }
        return [...(reactions ?? []), { reaction_id, url, number: 1, users: [{ id: user_id, name: user_name }] }];
      };

      this.updateReactionsOfPost(post_id, applyReaction);
    });

    this.notificationService.reactionDeleted$.subscribe(event => {
      const { post_id, reaction_id, user_id } = event.data;
      this.updateReactionsOfPost(post_id, reactions => removeReactionUser(reactions, reaction_id, user_id));
    });
  }

  /** Replaces the reactions of a post, whether it came from the API or over WebSocket. */
  private updateReactionsOfPost(postId: number, change: (reactions: Post['reactions']) => Post['reactions']): void {
    if (this.postsSignal().some(p => p.id === postId)) {
      this.postsSignal.update(posts => posts.map(p =>
        p.id === postId ? { ...p, reactions: change(p.reactions) } : p
      ));
      return;
    }
    if (this.wsNewPostsSignal().some(e => e.post.id === postId)) {
      this.wsNewPostsSignal.update(entries => entries.map(e =>
        e.post.id === postId
          ? { ...e, post: { ...e.post, reactions: change(e.post.reactions) } }
          : e
      ));
    }
  }

  clear(): void {
    this.postsSignal.set([]);
    this.wsNewPostsSignal.set([]);
    this.topicSignal.update(t => ({ ...t, id: 0 }));
  }

  loadPost(id: number) {
    return this.apiService.get<Post>(`post/${id}`);
  }

  loadTopic(id: number) {
    return this.apiService.get<Topic>('topic/get/' + id.toString());
  }

  setTopic(data: Topic): void {
    const enrichedTopic = this.enrichTopicWithPermissions(data);
    this.topicSignal.set(enrichedTopic);
  }

  loadPosts(topicId: number, page: number, postId?: number) {
    this.loadPostsSubject.next({ topicId, page, postId });
  }

  requestCatchup(): void {
    const topicId = this.topic().id;
    const posts = this.postsSignal();
    if (!topicId || !posts.length) return;
    const maxPostId = Math.max(...posts.map(p => p.id));
    this.notificationService.sendMessage({ type: 'topic_view', topic_id: topicId, post_id: maxPostId });
  }

  createPost(data: any) {
    return this.apiService.post('post/create', data);
  }

  updatePost(id: number, data: any) {
    return this.apiService.post(`post/update/${id}`, data);
  }


  deletePost(id: number) {
    return this.apiService.post(`post/delete/${id}`, {});
  }

  deleteTopic(id: number) {
    return this.apiService.post(`topic/delete/${id}`, {});
  }

  removeLocalPost(postId: number) {
    this.postsSignal.update(posts => posts.filter(p => p.id !== postId));
  }


  createTopic(data: CreateTopicRequest, endpoint = 'topic/create') {
    return this.apiService.post(endpoint, data);
  }

  previewTopic(data: any) {
    return this.apiService.post<any>('post/preview', data);
  }

  updateTopic(id: number, data: any) {
    return this.apiService.post(`topic/update/${id}`, data);
  }

  private normalizePost(post: Post): Post {
    return { ...post, reactions: Array.isArray(post.reactions) ? post.reactions : [] };
  }

  updateLocalPost(updatedPost: Post) {
    const inApiPosts = this.postsSignal().some(p => p.id === updatedPost.id);
    if (inApiPosts) {
      this.postsSignal.update(posts => posts.map(p =>
        p.id === updatedPost.id ? this.normalizePost({ can_edit: p.can_edit, ...updatedPost }) : p
      ));
      return;
    }
    const inWsPosts = this.wsNewPostsSignal().some(e => e.post.id === updatedPost.id);
    if (inWsPosts) {
      this.wsNewPostsSignal.update(entries => entries.map(e =>
        e.post.id === updatedPost.id
          ? { ...e, post: this.normalizePost({ can_edit: e.post.can_edit, ...updatedPost }) }
          : e
      ));
    }
  }

  updatePostReactions(postId: number, reactions: Post['reactions']) {
    this.postsSignal.update(posts =>
      posts.map(p => p.id === postId ? { ...p, reactions } : p)
    );
  }

  updateLocalTopic(updatedTopic: Topic) {
    const enrichedTopic = this.enrichTopicWithPermissions(updatedTopic);
    this.topicSignal.set(enrichedTopic);
  }

  updateTopicStatus(status: number) {
    this.topicSignal.update(topic => ({ ...topic, status }));
  }

  updateEpisodeStatus(episodeStatus: number) {
    this.topicSignal.update(topic => ({
      ...topic,
      episode: topic.episode ? { ...topic.episode, episode_status: episodeStatus } : null
    }));
  }

  updateCharacterStatus(characterStatus: number) {
    this.topicSignal.update(topic => ({
      ...topic,
      character: topic.character ? { ...topic.character, character_status: characterStatus } : null
    }));
  }

  updateWantedCharacterStatus(wantedCharacterStatus: number) {
    this.topicSignal.update(topic => ({
      ...topic,
      wanted_character: topic.wanted_character ? { ...topic.wanted_character, wanted_character_status: wantedCharacterStatus } : null
    }));
  }

  private handleNewPost(post: Post, totalPosts: number) {
    if (this.postsSignal().some(p => p.id === post.id) || this.wsNewPostsSignal().some(e => e.post.id === post.id)) return;

    const postsPerPage = this.boardService.board().posts_per_page || 15;
    const newPostPage = Math.ceil(totalPosts / postsPerPage) || 1;

    this.topicSignal.update(topic => ({ ...topic, post_number: totalPosts }));

    const normalized = this.normalizePost(post);
    this.wsNewPostsSignal.update(entries => [...entries, { post: normalized, page: newPostPage }]);

    this.notificationService.sendMessage({ type: 'topic_view', topic_id: post.topic_id, post_id: post.id });
    this.notificationService.checkPostIds([post.id]);

    const currentUser = this.authService.currentUser();
    if (currentUser && currentUser.id === post.author_user_id) {
      this.ownPostAddedSubject.next({ postId: post.id, page: newPostPage });
    }
  }

private enrichTopicWithPermissions(topic: Topic): Topic {
    return topic;
  }
}

/** Takes one user off a reaction chip; the chip disappears when nobody is left on it. */
export function removeReactionUser(reactions: Post['reactions'], reactionId: number, userId: number): Post['reactions'] {
  return (reactions ?? []).flatMap(r => {
    if (r.reaction_id !== reactionId || !r.users.some(u => u.id === userId)) return [r];
    const users = r.users.filter(u => u.id !== userId);
    return users.length > 0 ? [{ ...r, number: r.number - 1, users }] : [];
  });
}
