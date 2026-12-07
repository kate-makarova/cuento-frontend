import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** An audio link and where it is from: '' for a direct audio file, else a streaming service ([audio source_site=…]). */
export interface AudioPick {
  sourceSite: string;
  url: string;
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
  /** Emitted on submit with the trimmed link, which may be empty. */
  picked = output<AudioPick>();

  source = linkedSignal(() => this.initialSource());
  url = linkedSignal(() => this.initialUrl());

  readonly directLabel = $localize`:@@postform.audioSourceDirect:Direct audio file`;

  submit() {
    this.picked.emit({ sourceSite: this.source(), url: this.url().trim() });
  }

  /** Goes back to the initial source and link, e.g. after the link was used. */
  reset() {
    this.source.set(this.initialSource());
    this.url.set(this.initialUrl());
  }
}
