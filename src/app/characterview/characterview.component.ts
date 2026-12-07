import { Component, inject, Input, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { CharacterSheetHeaderSlotDirective } from '../components/character-sheet-header/character-sheet-header-slot.directive';
import { AssociationsBlockComponent } from '../components/associations-block/associations-block.component';
import { CharacterService } from '../services/character.service';
import { UserInfoComponent } from '../components/user-info/user-info.component';

@Component({
  selector: 'app-characterview',
  host: { class: 'pun-page' },
  imports: [
    AssociationsBlockComponent,
    RouterLink,
    CharacterSheetHeaderSlotDirective,
    UserInfoComponent
  ],
  templateUrl: './characterview.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
})
export class CharacterviewComponent implements OnInit {
  @Input() id?: number;

  private characterService = inject(CharacterService);
  private router = inject(Router);

  character = this.characterService.character;

  ngOnInit() {
    if (this.id) {
      this.characterService.loadCharacter(this.id).subscribe({
        next: (data) => this.characterService.characterSignal.set(data),
        error: (err) => {
          if (err.status === 404) {
            setTimeout(() => this.router.navigate(['/404']));
          } else {
            console.error('Failed to load character', err);
          }
        }
      });
    }
  }
}
