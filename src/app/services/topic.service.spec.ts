import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { Subject } from 'rxjs';
import { TopicService, removeReactionUser } from './topic.service';
import { ApiService } from './api.service';
import { NotificationService } from './notification.service';
import { Post, PostReaction } from '../models/Post';
import { ReactionDeletedEvent } from '../models/event';

function chip(reactionId: number, userIds: number[]): PostReaction {
  return {
    reaction_id: reactionId,
    url: `r${reactionId}.png`,
    number: userIds.length,
    users: userIds.map(id => ({ id, name: `User${id}` }))
  };
}

describe('removeReactionUser', () => {
  const cases: { name: string; input: PostReaction[] | undefined; reactionId: number; userId: number; expected: PostReaction[] }[] = [
    { name: 'removes the user and lowers the count', input: [chip(1, [5, 6])], reactionId: 1, userId: 5, expected: [chip(1, [6])] },
    { name: 'drops the chip when its last user leaves', input: [chip(1, [5]), chip(2, [5])], reactionId: 1, userId: 5, expected: [chip(2, [5])] },
    { name: 'leaves other reactions of the same user alone', input: [chip(1, [5]), chip(2, [5, 6])], reactionId: 2, userId: 5, expected: [chip(1, [5]), chip(2, [6])] },
    { name: 'ignores a user who is not on the chip', input: [chip(1, [6])], reactionId: 1, userId: 5, expected: [chip(1, [6])] },
    { name: 'ignores an unknown reaction', input: [chip(1, [5])], reactionId: 9, userId: 5, expected: [chip(1, [5])] },
    { name: 'handles a post without reactions', input: undefined, reactionId: 1, userId: 5, expected: [] }
  ];

  for (const c of cases) {
    it(c.name, () => {
      expect(removeReactionUser(c.input, c.reactionId, c.userId)).toEqual(c.expected);
    });
  }
});

describe('TopicService reaction_deleted', () => {
  let service: TopicService;
  const reactionDeleted$ = new Subject<ReactionDeletedEvent>();

  const post = (id: number, reactions: PostReaction[]): Post => ({ id, topic_id: 1, reactions } as Post);
  const deleted = (postId: number, reactionId: number, userId: number): ReactionDeletedEvent =>
    ({ type: 'reaction_deleted', data: { post_id: postId, reaction_id: reactionId, user_id: userId } });

  beforeEach(() => {
    const notifications = {
      wsConnected$: new Subject(),
      postCreated$: new Subject(),
      postUpdated$: new Subject(),
      reactionCreated$: new Subject(),
      reactionDeleted$
    };
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, RouterTestingModule],
      providers: [
        { provide: ApiService, useValue: jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post']) },
        { provide: NotificationService, useValue: notifications }
      ]
    });
    service = TestBed.inject(TopicService);
  });

  it('updates a post loaded from the API', () => {
    (service as any).postsSignal.set([post(1, [chip(3, [5, 6])]), post(2, [chip(3, [5])])]);

    reactionDeleted$.next(deleted(1, 3, 5));

    expect(service.posts()[0].reactions).toEqual([chip(3, [6])]);
    expect(service.posts()[1].reactions).toEqual([chip(3, [5])]);
  });

  it('updates a post that arrived over WebSocket', () => {
    (service as any).wsNewPostsSignal.set([{ post: post(7, [chip(3, [5])]), page: 1 }]);

    reactionDeleted$.next(deleted(7, 3, 5));

    expect(service.wsNewPosts()[0].post.reactions).toEqual([]);
  });
});
