import { isPlayableSource } from './playable-tracks';

describe('isPlayableSource', () => {
  const cases: { name: string; source: string | null; expected: boolean }[] = [
    { name: 'direct file', source: null, expected: true },
    { name: 'empty source', source: '', expected: true },
    { name: 'soundcloud', source: 'soundcloud', expected: true },
    { name: 'soundcloud any case', source: 'SoundCloud', expected: true },
    { name: 'spotify', source: 'spotify', expected: false },
    { name: 'archive', source: 'archive', expected: false },
    { name: 'bandcamp', source: 'bandcamp', expected: false },
  ];
  cases.forEach(c => it(c.name, () => expect(isPlayableSource(c.source)).toBe(c.expected)));
});
