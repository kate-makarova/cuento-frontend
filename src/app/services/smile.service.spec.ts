import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { firstValueFrom, of, throwError } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { SmileService, isOwnNextVersion, smileOrder } from './smile.service';
import { Smile, SmileTree } from '../models/Smile';

const smile = (id: number): Smile => ({ id, text_form: '', url: `https://x/${id}.png`, category: null });

function makeTree(version: string, uploaded: Smile[] = [smile(7)]): SmileTree {
  return { version, categories: [{ id: 1, name: 'Faces', smiles: [smile(1), smile(2)] }], uploaded };
}

describe('isOwnNextVersion', () => {
  it('accepts only the next own version with the same forum-wide part', () => {
    expect(isOwnNextVersion('3.4', '3.5')).toBeTrue();
    expect(isOwnNextVersion('3.4', '3.6')).toBeFalse();
    expect(isOwnNextVersion('3.4', '4.5')).toBeFalse();
    expect(isOwnNextVersion('3.4', '')).toBeFalse();
    expect(isOwnNextVersion('', '3.5')).toBeFalse();
  });
});

describe('smileOrder', () => {
  it('lists category smiles first, then uploaded ones', () => {
    expect(smileOrder(makeTree('0.0'))).toEqual([1, 2, 7]);
  });
});

describe('SmileService', () => {
  let service: SmileService;
  let api: { get: jasmine.Spy; post: jasmine.Spy; postForm: jasmine.Spy };
  const currentUser = signal<{ id: number } | null>({ id: 2 });

  function cachedTree(): SmileTree | null {
    const raw = localStorage.getItem('smiles');
    return raw ? JSON.parse(raw).tree : null;
  }

  /** Serves the given tree from /smiles and the given version from /smiles/version. */
  function serve(tree: SmileTree, version = tree.version) {
    api.get.and.callFake((endpoint: string) => endpoint === 'smiles' ? of(tree) : of({ version }));
  }

  async function primeCache(tree: SmileTree) {
    serve(tree);
    await firstValueFrom(service.load());
    api.get.calls.reset();
  }

  beforeEach(() => {
    localStorage.removeItem('smiles');
    currentUser.set({ id: 2 });
    api = { get: jasmine.createSpy('get'), post: jasmine.createSpy('post'), postForm: jasmine.createSpy('postForm') };
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { currentUser } },
      ],
    });
    service = TestBed.inject(SmileService);
  });

  afterEach(() => localStorage.removeItem('smiles'));

  describe('load', () => {
    it('fetches and caches the tree when nothing is cached', async () => {
      serve(makeTree('1.0'));

      const tree = await firstValueFrom(service.load());

      expect(tree.version).toBe('1.0');
      expect(api.get).toHaveBeenCalledWith('smiles');
      expect(cachedTree()?.version).toBe('1.0');
    });

    it('uses the cache while the server version matches', async () => {
      await primeCache(makeTree('1.0'));
      serve(makeTree('1.0', [smile(99)]));

      const tree = await firstValueFrom(service.load());

      expect(api.get).toHaveBeenCalledOnceWith('smiles/version');
      expect(tree.uploaded.map(s => s.id)).toEqual([7]);
    });

    it('refetches when the server version changed', async () => {
      await primeCache(makeTree('1.0'));
      serve(makeTree('2.0', [smile(99)]));

      const tree = await firstValueFrom(service.load());

      expect(api.get).toHaveBeenCalledWith('smiles');
      expect(tree.uploaded.map(s => s.id)).toEqual([99]);
      expect(cachedTree()?.version).toBe('2.0');
    });

    it('ignores another user\'s cache', async () => {
      await primeCache(makeTree('1.0'));
      currentUser.set({ id: 5 });
      serve(makeTree('1.0', []));

      const tree = await firstValueFrom(service.load());

      expect(api.get).toHaveBeenCalledWith('smiles');
      expect(tree.uploaded).toEqual([]);
    });

    it('refetches when the cache is unreadable', async () => {
      localStorage.setItem('smiles', '{broken');
      serve(makeTree('1.0'));

      await firstValueFrom(service.load());

      expect(api.get).toHaveBeenCalledWith('smiles');
      expect(cachedTree()?.version).toBe('1.0');
    });
  });

  describe('own writes', () => {
    beforeEach(async () => primeCache(makeTree('1.0')));

    it('adds an uploaded smile to the end of the cache', async () => {
      api.postForm.and.returnValue(of({ ...smile(8), version: '1.1' }));

      const uploaded = await firstValueFrom(service.upload(new File([], 'a.png')));

      expect(uploaded).toEqual(smile(8));
      expect(cachedTree()?.uploaded.map(s => s.id)).toEqual([7, 8]);
      expect(cachedTree()?.version).toBe('1.1');
    });

    it('drops a deleted smile from the cache', async () => {
      api.get.and.returnValue(of({ version: '1.1' }));

      await firstValueFrom(service.delete(7));

      expect(api.get).toHaveBeenCalledWith('smile/delete/7');
      expect(cachedTree()?.uploaded).toEqual([]);
    });

    it('rewrites the cache with a saved order', async () => {
      api.post.and.returnValue(of({ version: '1.1' }));
      const categories = [{ id: 1, name: 'Faces', smiles: [smile(2), smile(1)] }];

      await firstValueFrom(service.saveOrder(categories, [smile(7)]));

      expect(api.post).toHaveBeenCalledWith('smile/order', { smile_ids: [2, 1, 7] });
      expect(cachedTree()?.categories[0].smiles.map(s => s.id)).toEqual([2, 1]);
      expect(cachedTree()?.version).toBe('1.1');
    });

    it('drops the cache when other changes happened meanwhile', async () => {
      api.post.and.returnValue(of({ version: '2.1' }));

      await firstValueFrom(service.saveOrder(makeTree('1.0').categories, []));

      expect(localStorage.getItem('smiles')).toBeNull();
    });

    it('leaves the cache alone when saving fails', async () => {
      api.post.and.returnValue(throwError(() => new Error('500')));

      await expectAsync(firstValueFrom(service.saveOrder([], []))).toBeRejected();

      expect(cachedTree()?.version).toBe('1.0');
      expect(cachedTree()?.uploaded.map(s => s.id)).toEqual([7]);
    });
  });
});
