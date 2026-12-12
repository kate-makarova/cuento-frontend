/** Sources a page can start, pause and hear finish: direct audio files (no source) and SoundCloud. Spotify, Archive and Bandcamp have no usable API. */
export function isPlayableSource(sourceSite: string | null): boolean {
  return !sourceSite || sourceSite.toLowerCase() === 'soundcloud';
}
