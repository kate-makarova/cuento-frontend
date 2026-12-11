import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** An audio link and where it is from: '' for a direct audio file, else a streaming service ([audio source_site=…]). */
export interface AudioPick {
  sourceSite: string;
  url: string;
}

/** The sources an audio link can come from, as the post [audio] tag knows them. */
export function audioSources(): { value: string; label: string }[] {
  return [
    { value: '', label: $localize`:@@postform.audioSourceDirect:Direct audio file` },
    { value: 'soundcloud', label: 'SoundCloud' },
    { value: 'spotify', label: 'Spotify' },
    { value: 'archive', label: 'Archive.org' },
    { value: 'bandcamp', label: 'Bandcamp' },
  ];
}

/**
 * Picks an audio link the way posts embed one: a direct audio file, or a SoundCloud, Spotify,
 * Archive.org or Bandcamp link. Used by the post toolbar and the playlist editor.
 */
@Component({
  selector: 'app-audio-source-picker',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './audio-source-picker.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AudioSourcePickerComponent {
  initialSource = input('');
  initialUrl = input('');
  actionLabel = input($localize`:@@postform.audioInsert:Insert`);
  /** Turns the submit button (and Enter in the link field) off. */
  disabled = input(false);
  /** Emitted on submit with the trimmed link, which may be empty. */
  picked = output<AudioPick>();
  /** Emitted when the user leaves the link field, with the source and the trimmed link. */
  linkLeft = output<AudioPick>();

  source = linkedSignal(() => this.initialSource());
  url = linkedSignal(() => this.initialUrl());

  readonly sources = audioSources();

  submit() {
    if (!this.disabled()) this.picked.emit(this.pick());
  }

  leaveLink() {
    this.linkLeft.emit(this.pick());
  }

  private pick(): AudioPick {
    return { sourceSite: this.source(), url: this.url().trim() };
  }
}
