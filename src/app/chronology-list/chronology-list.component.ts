import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ChronologyListBlockComponent } from '../components/chronology-list-block/chronology-list-block.component';

/** All chronologies. Reached by URL and from faction pages; not linked from the navigation. */
@Component({
  selector: 'app-chronology-list',
  standalone: true,
  host: { class: 'pun-page' },
  imports: [ChronologyListBlockComponent],
  template: `
    <h1 i18n="@@chronologyList.title">Chronologies</h1>
    <app-chronology-list-block />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChronologyListComponent {}
