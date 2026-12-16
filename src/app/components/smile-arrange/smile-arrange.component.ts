import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CdkDrag, CdkDragDrop, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { Smile, SmileSections } from '../../models/Smile';

/**
 * Drag-and-drop view of the smile picker's sections, where each smile moves only within its own section.
 * Loaded on demand (@defer in the BB toolbar) so @angular/cdk stays out of the initial bundle.
 */
@Component({
  selector: 'app-smile-arrange',
  standalone: true,
  imports: [CdkDropList, CdkDrag],
  templateUrl: './smile-arrange.component.html',
  styleUrl: './smile-arrange.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SmileArrangeComponent {
  readonly sections = input.required<SmileSections>();
  /** Emits all sections after a smile was dropped at a new position. */
  readonly reordered = output<SmileSections>();

  /** Moves a smile within its section: an admin category id, or 'uploaded'. */
  move(section: number | 'uploaded', event: Pick<CdkDragDrop<Smile[]>, 'previousIndex' | 'currentIndex'>) {
    if (event.previousIndex === event.currentIndex) return;
    const move = (list: Smile[]) => {
      const copy = [...list];
      moveItemInArray(copy, event.previousIndex, event.currentIndex);
      return copy;
    };
    const { categories, uploaded } = this.sections();
    this.reordered.emit({
      categories: section === 'uploaded' ? categories : categories.map(c => c.id === section ? { ...c, smiles: move(c.smiles) } : c),
      uploaded: section === 'uploaded' ? move(uploaded) : uploaded,
    });
  }
}
