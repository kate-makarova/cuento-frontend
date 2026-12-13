import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, Observable, Subject, finalize, of, switchMap, take } from 'rxjs';
import { CharacterService, WantedReclaimItem } from './character.service';

export type ReclaimChoice = 'reclaim' | 'skip' | 'cancel';

/**
 * Activating or accepting a character first asks whether to claim its wanted
 * listing again, when the backend reports one that is active and free.
 * The question is shown by ReclaimWantedModalComponent in the app shell, so it
 * works from any page, including custom character sheet templates.
 */
@Injectable({ providedIn: 'root' })
export class CharacterActivationService {
  private characterService = inject(CharacterService);
  private answers = new Subject<ReclaimChoice>();

  /** The wanted listing currently offered for re-claim; null when no question is open. */
  readonly prompt = signal<WantedReclaimItem | null>(null);

  /** Emits the activate response, or completes without a value when the admin cancels. */
  activate(id: number) {
    return this.withReclaimPrompt(id, reclaim => this.characterService.activateCharacter(id, reclaim));
  }

  /** Emits the accept response, or completes without a value when the admin cancels. */
  accept(id: number) {
    return this.withReclaimPrompt(id, reclaim => this.characterService.acceptCharacter(id, reclaim));
  }

  answer(choice: ReclaimChoice) {
    this.prompt.set(null);
    this.answers.next(choice);
  }

  private withReclaimPrompt<T>(id: number, send: (reclaim: boolean) => Observable<T>): Observable<T> {
    return this.characterService.getWantedReclaim(id).pipe(
      switchMap(({ wanted_character }) => wanted_character ? this.ask(wanted_character) : of<ReclaimChoice>('skip')),
      switchMap(choice => choice === 'cancel' ? EMPTY : send(choice === 'reclaim')),
    );
  }

  private ask(wanted: WantedReclaimItem): Observable<ReclaimChoice> {
    this.prompt.set(wanted);
    return this.answers.pipe(take(1), finalize(() => this.prompt.set(null)));
  }
}
