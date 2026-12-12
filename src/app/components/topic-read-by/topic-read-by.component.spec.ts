import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TopicReadByComponent } from './topic-read-by.component';
import { NotificationService } from '../../services/notification.service';
import { TopicViewersUpdateEvent } from '../../models/event';
import { RouterTestingModule } from '@angular/router/testing';
import { signal } from '@angular/core';

describe('TopicReadByComponent', () => {
  let fixture: ComponentFixture<TopicReadByComponent>;
  const topicViewers = signal<TopicViewersUpdateEvent | null>(null);

  const update = (topicId: number, names: string[]): TopicViewersUpdateEvent => ({
    type: 'topic_viewers_update',
    topic_id: topicId,
    data: names.map((username, i) => ({ id: i + 1, username, avatar: null })),
  });
  const links = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a'));
  const count = () => (fixture.nativeElement as HTMLElement).querySelector('p')!.textContent!.match(/\((\d+)\)/)![1];

  beforeEach(async () => {
    topicViewers.set(null);
    await TestBed.configureTestingModule({
      imports: [TopicReadByComponent, RouterTestingModule],
      providers: [{ provide: NotificationService, useValue: { topicViewers } }],
    }).compileComponents();

    fixture = TestBed.createComponent(TopicReadByComponent);
    fixture.componentRef.setInput('topicId', 5);
  });

  it('shows the list that arrived before the block was created', () => {
    topicViewers.set(update(5, ['Anna', 'Boris']));
    fixture.detectChanges();

    expect(links().map(a => a.textContent)).toEqual(['Anna', 'Boris']);
    expect(links()[0].getAttribute('href')).toBe('/profile/1');
    expect(count()).toBe('2');
  });

  it('ignores the list of another topic', () => {
    topicViewers.set(update(4, ['Anna']));
    fixture.detectChanges();

    expect(links().length).toBe(0);
    expect(count()).toBe('0');
  });

  it('follows the topic when the user switches to another one', () => {
    topicViewers.set(update(5, ['Anna']));
    fixture.detectChanges();

    fixture.componentRef.setInput('topicId', 6);
    fixture.detectChanges();
    expect(links().length).toBe(0);

    topicViewers.set(update(6, ['Boris', 'Clara']));
    fixture.detectChanges();
    expect(links().map(a => a.textContent)).toEqual(['Boris', 'Clara']);
  });
});
