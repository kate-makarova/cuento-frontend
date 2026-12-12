import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { MAX_TRACK_TITLE_LENGTH, SoundCloudTitleService } from './soundcloud-title.service';
import { authInterceptor } from '../auth.interceptor';
import { AuthService } from './auth.service';

const TRACK = 'https://soundcloud.com/forss/flickermood';

describe('SoundCloudTitleService', () => {
  let service: SoundCloudTitleService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        // A signed-in user: the app's interceptor adds this token to every HttpClient request.
        { provide: AuthService, useValue: { authToken: () => 'secret-token', isAccessTokenExpired: () => false } },
      ],
    });
    service = TestBed.inject(SoundCloudTitleService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function oembed() {
    return http.expectOne(r => r.url === 'https://soundcloud.com/oembed');
  }

  it('answers the title from SoundCloud oEmbed', async () => {
    const title = firstValueFrom(service.fetchTitle(`  ${TRACK} `));
    const req = oembed();
    expect(req.request.params.get('format')).toBe('json');
    expect(req.request.params.get('url')).toBe(TRACK);
    req.flush({ title: ' Flickermood by Forss ' });
    expect(await title).toBe('Flickermood by Forss');
  });

  it('sends none of the app headers to SoundCloud, even for a signed-in user', () => {
    // The app's own requests do carry the token, so the interceptor is really in place.
    TestBed.inject(HttpClient).get('/api/anything').subscribe();
    expect(http.expectOne('/api/anything').request.headers.get('Authorization')).toBe('Bearer secret-token');

    service.fetchTitle(TRACK).subscribe();
    const req = oembed();
    expect(req.request.headers.keys()).toEqual([]);
    req.flush({ title: 'x' });
  });

  const notSoundCloud = ['https://x.com/a.mp3', 'https://open.spotify.com/track/1', 'https://soundcloud.com.evil.com/a', 'javascript:alert(1)', ''];
  notSoundCloud.forEach(url => it(`asks nothing for "${url}"`, async () => {
    expect(await firstValueFrom(service.fetchTitle(url))).toBeNull();
    http.expectNone(() => true);
  }));

  const noTitle: { name: string; answer: object }[] = [
    { name: 'no title field', answer: {} },
    { name: 'blank title', answer: { title: '  ' } },
    { name: 'title not a string', answer: { title: 5 } },
  ];
  noTitle.forEach(c => it(`answers null for ${c.name}`, async () => {
    const title = firstValueFrom(service.fetchTitle(TRACK));
    oembed().flush(c.answer);
    expect(await title).toBeNull();
  }));

  it('answers null when SoundCloud fails, and asks again next time', async () => {
    const first = firstValueFrom(service.fetchTitle(TRACK));
    oembed().flush('nope', { status: 404, statusText: 'Not Found' });
    expect(await first).toBeNull();

    const second = firstValueFrom(service.fetchTitle(TRACK));
    oembed().flush({ title: 'Back' });
    expect(await second).toBe('Back');
  });

  it('asks once per link', async () => {
    const first = firstValueFrom(service.fetchTitle(TRACK));
    oembed().flush({ title: 'Flickermood by Forss' });
    await first;
    expect(await firstValueFrom(service.fetchTitle(TRACK))).toBe('Flickermood by Forss');
  });

  it('cuts a long title to the column length', async () => {
    const title = firstValueFrom(service.fetchTitle(TRACK));
    oembed().flush({ title: 'a'.repeat(300) });
    expect((await title)?.length).toBe(MAX_TRACK_TITLE_LENGTH);
  });
});
