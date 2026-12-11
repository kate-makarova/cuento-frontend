import { TestBed } from '@angular/core/testing';
import { SoundCloudApi, SoundCloudWidgetService } from './soundcloud-widget.service';

describe('SoundCloudWidgetService', () => {
  const win = window as Window & { SC?: SoundCloudApi };
  let service: SoundCloudWidgetService;

  function apiScripts() {
    return document.head.querySelectorAll('script[src="https://w.soundcloud.com/player/api.js"]');
  }

  beforeEach(() => {
    delete win.SC;
    apiScripts().forEach(s => s.remove());
    service = TestBed.inject(SoundCloudWidgetService);
  });

  afterEach(() => {
    delete win.SC;
    apiScripts().forEach(s => s.remove());
  });

  it('uses the API already on the page without adding the script', async () => {
    const api = { Widget: Object.assign(() => ({}), { Events: {} }) } as unknown as SoundCloudApi;
    win.SC = api;
    expect(await service.load()).toBe(api);
    expect(apiScripts().length).toBe(0);
  });

  it('adds the script once however many players ask', () => {
    service.load().catch(() => undefined);
    service.load().catch(() => undefined);
    expect(apiScripts().length).toBe(1);
  });

  it('resolves with the API once the script has loaded', async () => {
    const loading = service.load();
    const api = { Widget: Object.assign(() => ({}), { Events: {} }) } as unknown as SoundCloudApi;
    win.SC = api;
    apiScripts()[0].dispatchEvent(new Event('load'));
    expect(await loading).toBe(api);
  });

  it('rejects when the script fails, and tries again on the next call', async () => {
    const loading = service.load();
    apiScripts()[0].dispatchEvent(new Event('error'));
    await expectAsync(loading).toBeRejected();
    apiScripts().forEach(s => s.remove());
    service.load().catch(() => undefined);
    expect(apiScripts().length).toBe(1);
  });
});
