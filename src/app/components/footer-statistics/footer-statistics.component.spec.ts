import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FooterStatisticsComponent } from './footer-statistics.component';
import { ApiService } from '../../services/api.service';

describe('FooterStatisticsComponent', () => {
  it('shows guests, bots and users separately', () => {
    const responses: Record<string, unknown> = {
      'active-users': { guests: 2, bots: 3, users: [{ id: 1, username: 'a' }, { id: 2, username: 'b' }] },
      'user/recent': [],
      'character/recent': [],
    };
    TestBed.configureTestingModule({
      imports: [FooterStatisticsComponent],
      providers: [provideRouter([]), { provide: ApiService, useValue: { get: (url: string) => of(responses[url] ?? {}) } }],
    });
    const fixture = TestBed.createComponent(FooterStatisticsComponent);
    fixture.detectChanges();

    const active = (fixture.nativeElement.querySelector('#pun-active') as HTMLElement).textContent!.replace(/\s+/g, ' ');
    expect(active).toContain('2 guests,');
    expect(active).toContain('3 bots,');
    expect(active).toContain('2 users:');
  });
});
