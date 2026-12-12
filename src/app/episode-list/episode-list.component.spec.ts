import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { EpisodeListComponent } from './episode-list.component';
import { ApiService } from '../services/api.service';
import { EpisodeFilterRequest } from '../models/Episode';

describe('EpisodeListComponent', () => {
  let listRequests: EpisodeFilterRequest[];
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    listRequests = [];
    const api = {
      get: () => of([]),
      post: (endpoint: string, body: any) => {
        if (endpoint === 'episodes/get') listRequests.push(body);
        return of([]);
      },
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'episode-list', component: EpisodeListComponent }]),
        { provide: ApiService, useValue: api },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  function headers(): string[] {
    return Array.from(harness.routeNativeElement!.querySelectorAll('.episode-table th'))
      .map(th => th.textContent!.trim());
  }

  function currentUrl(): string {
    return TestBed.inject(Router).url;
  }

  it('uses default columns and order when the URL has none', async () => {
    await harness.navigateByUrl('/episode-list');

    expect(listRequests.length).toBe(1);
    expect(listRequests[0].order).toEqual([]);
    expect(headers().length).toBe(5);
  });

  it('applies order and columns from the initial URL', async () => {
    await harness.navigateByUrl('/episode-list?order=-name&columns=name,topic_status');

    expect(listRequests.length).toBe(1);
    expect(listRequests[0].order).toEqual(['-name']);
    const shown = headers();
    expect(shown.length).toBe(2);
    expect(shown[0]).toContain('▼');
  });

  it('reloads with new order, columns and filters when the URL changes while open', async () => {
    await harness.navigateByUrl('/episode-list?order=-name&columns=name,topic_status');

    await harness.navigateByUrl('/episode-list?order=last_post_date&columns=name&subforums=3&page=2');

    expect(listRequests.length).toBe(2);
    const latest = listRequests[1];
    expect(latest.order).toEqual(['last_post_date']);
    expect(latest.subforum_ids).toEqual([3]);
    expect(latest.page).toBe(2);
    expect(headers().length).toBe(1);
    expect(headers()[0]).toContain('⇅');
  });

  it('resets state for params the new URL leaves out', async () => {
    await harness.navigateByUrl('/episode-list?order=-name&subforums=3&columns=name');

    await harness.navigateByUrl('/episode-list');

    const latest = listRequests[listRequests.length - 1];
    expect(latest.order).toEqual([]);
    expect(latest.subforum_ids).toEqual([]);
    expect(headers().length).toBe(5);
  });

  it('sorting writes the order to the URL and loads the list once', async () => {
    await harness.navigateByUrl('/episode-list?columns=name');

    (harness.routeNativeElement!.querySelector('.sort-btn') as HTMLButtonElement).click();
    await harness.fixture.whenStable();

    expect(listRequests.length).toBe(2);
    expect(listRequests[1].order).toEqual(['name']);
    expect(decodeURIComponent(currentUrl())).toContain('order=name');
  });

  it('toggling a column writes it to the URL without reloading the list', async () => {
    await harness.navigateByUrl('/episode-list?columns=name');

    const checkboxes = harness.routeNativeElement!.querySelectorAll('.column-selector input[type="checkbox"]');
    (checkboxes[2] as HTMLInputElement).click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(listRequests.length).toBe(1);
    expect(decodeURIComponent(currentUrl())).toContain('columns=name,topic_status');
    expect(headers().length).toBe(2);
  });
});
