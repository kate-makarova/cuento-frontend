import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ToastComponent } from './toast.component';
import { aiNotification } from '../../services/notification.service.spec';
import { NotificationData } from '../../models/event';

describe('ToastComponent', () => {
  let component: ToastComponent;
  let fixture: ComponentFixture<ToastComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ToastComponent, HttpClientTestingModule]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ToastComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('ToastComponent AI message notifications', () => {
  let fixture: ComponentFixture<ToastComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ToastComponent, HttpClientTestingModule],
      providers: [provideRouter([]), provideNoopAnimations()]
    }).compileComponents();

    fixture = TestBed.createComponent(ToastComponent);
    fixture.componentInstance.notifications = [aiNotification(1, 10)];
    fixture.detectChanges();
  });

  it('shows an AI label and a link to the AI chat', () => {
    expect(fixture.nativeElement.querySelector('.toast-label').textContent.trim()).toBe('AI');
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.toast-content a');
    expect(link.textContent?.trim()).toBe('You have a message from AI');
    expect(link.getAttribute('href')).toBe('/ai-chat');
  });
});

describe('ToastComponent account updates', () => {
  let fixture: ComponentFixture<ToastComponent>;

  function accountUpdate(key: string): NotificationData {
    return {
      ...aiNotification(1, 0),
      type: 'account_update',
      title: '',
      message: '',
      data: { income_type_key: key, amount: 3, total_amount: 7, post_id: 42, topic_id: 5 },
    };
  }

  function render(key: string): string {
    fixture = TestBed.createComponent(ToastComponent);
    fixture.componentInstance.notifications = [accountUpdate(key)];
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('.toast-text').textContent.replace(/\s+/g, ' ').trim();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ToastComponent, HttpClientTestingModule],
      providers: [provideRouter([]), provideNoopAnimations()]
    }).compileComponents();
  });

  it('says the reward of a deleted post was taken back', () => {
    const text = render('currency_spend_post_delete');
    expect(text).toContain('You have lost 3');
    expect(text).toContain('for a deleted scene post.');
    expect(text).toContain('Your new total amount is 7');
    expect(text).not.toContain('earned');
  });

  it('says a game post reward was earned', () => {
    const text = render('currency_income_game_post');
    expect(text).toContain('You have earned 3');
    expect(fixture.nativeElement.querySelector('.toast-text a').getAttribute('href')).toBe('/viewtopic/5?post_id=42');
  });
});

describe('ToastComponent game notifications', () => {
  let fixture: ComponentFixture<ToastComponent>;

  function gameLink(postId: number): string | null {
    fixture = TestBed.createComponent(ToastComponent);
    fixture.componentInstance.notifications = [{
      ...aiNotification(1, 0),
      type: 'game',
      title: '',
      message: '',
      data: { topic_id: 5, topic_name: 'Scene', post_id: postId, type: 'post_created',
              user_character_id: 1, user_character_name: 'Mine', character_id: 2, character_name: 'Theirs' },
    }];
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('.toast-text a').getAttribute('href');
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ToastComponent, HttpClientTestingModule],
      providers: [provideRouter([]), provideNoopAnimations()]
    }).compileComponents();
  });

  it('links a new post notification to that post', () => {
    expect(gameLink(42)).toBe('/viewtopic/5?post_id=42');
  });

  it('links a notification without a post to the topic only', () => {
    expect(gameLink(0)).toBe('/viewtopic/5');
  });
});
