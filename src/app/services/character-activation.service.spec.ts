import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from './api.service';
import { CharacterActivationService } from './character-activation.service';
import { WantedReclaimItem } from './character.service';

describe('CharacterActivationService', () => {
  let service: CharacterActivationService;
  let api: jasmine.SpyObj<ApiService>;
  let results: unknown[];
  let completed: boolean;

  function serveReclaim(wanted: WantedReclaimItem | null) {
    api.get.and.returnValue(of({ wanted_character: wanted }));
  }

  function run(action: 'activate' | 'accept', id = 7) {
    service[action](id).subscribe({ next: r => results.push(r), complete: () => completed = true });
  }

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['get', 'post']);
    api.post.and.returnValue(of({ character_status: 0, topic_status: 0 }));
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    service = TestBed.inject(CharacterActivationService);
    results = [];
    completed = false;
  });

  it('activates without asking when nothing can be re-claimed', () => {
    serveReclaim(null);
    run('activate');

    expect(api.get).toHaveBeenCalledWith('character/7/wanted-reclaim');
    expect(service.prompt()).toBeNull();
    expect(api.post).toHaveBeenCalledWith('character/activate/7', { reclaim_wanted: false });
    expect(results).toEqual([{ character_status: 0, topic_status: 0 }]);
  });

  it('waits for an answer when the wanted listing is free', () => {
    serveReclaim({ id: 3, name: 'Baron' });
    run('activate');

    expect(service.prompt()).toEqual({ id: 3, name: 'Baron' });
    expect(api.post).not.toHaveBeenCalled();
  });

  it('activates and re-claims when the admin chooses to claim', () => {
    serveReclaim({ id: 3, name: 'Baron' });
    run('activate');
    service.answer('reclaim');

    expect(api.post).toHaveBeenCalledWith('character/activate/7', { reclaim_wanted: true });
    expect(service.prompt()).toBeNull();
    expect(results.length).toBe(1);
  });

  it('activates without the listing when the admin chooses "Activate only"', () => {
    serveReclaim({ id: 3, name: 'Baron' });
    run('activate');
    service.answer('skip');

    expect(api.post).toHaveBeenCalledWith('character/activate/7', { reclaim_wanted: false });
    expect(results.length).toBe(1);
  });

  it('sends nothing and completes without a result on cancel', () => {
    serveReclaim({ id: 3, name: 'Baron' });
    run('activate');
    service.answer('cancel');

    expect(api.post).not.toHaveBeenCalled();
    expect(results).toEqual([]);
    expect(completed).toBeTrue();
    expect(service.prompt()).toBeNull();
  });

  it('asks the same question when accepting a pending character', () => {
    serveReclaim({ id: 3, name: 'Baron' });
    run('accept', 9);
    expect(service.prompt()?.name).toBe('Baron');

    service.answer('reclaim');
    expect(api.post).toHaveBeenCalledWith('character/accept/9', { reclaim_wanted: true });
  });

  it('closes the question when the caller unsubscribes', () => {
    serveReclaim({ id: 3, name: 'Baron' });
    const sub = service.activate(7).subscribe();
    sub.unsubscribe();

    expect(service.prompt()).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  });
});
