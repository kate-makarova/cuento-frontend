import { formatBytes } from './format-bytes';

describe('formatBytes', () => {
  const GB = 1024 ** 3;
  const cases: [number, string][] = [
    [0, '0 B'],
    [512, '512 B'],
    [1536, '1.5 KB'],
    [5 * 1024 ** 2, '5.0 MB'],
    [2.25 * GB, '2.3 GB'],
    [3 * 1024 ** 4, '3.0 TB'],
    [2048 * 1024 ** 4, '2048.0 TB'],
  ];
  for (const [bytes, text] of cases) {
    it(`${bytes} → ${text}`, () => expect(formatBytes(bytes)).toBe(text));
  }
});
