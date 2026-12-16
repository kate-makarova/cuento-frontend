import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SmileArrangeComponent } from './smile-arrange.component';
import { Smile, SmileSections } from '../../models/Smile';

const smile = (id: number): Smile => ({ id, text_form: '', url: `https://x/${id}.png`, category: null });

describe('SmileArrangeComponent', () => {
  let fixture: ComponentFixture<SmileArrangeComponent>;
  let emitted: SmileSections[];

  function setup(sections: SmileSections) {
    fixture = TestBed.createComponent(SmileArrangeComponent);
    fixture.componentRef.setInput('sections', sections);
    emitted = [];
    fixture.componentInstance.reordered.subscribe(s => emitted.push(s));
    fixture.detectChanges();
  }

  function sectionNames(): string[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.smile-category-name')).map(n => n.textContent!.trim());
  }

  const sections: SmileSections = {
    categories: [
      { id: 1, name: 'Faces', smiles: [smile(1), smile(2), smile(3)] },
      { id: 2, name: 'Animals', smiles: [smile(4), smile(5)] },
    ],
    uploaded: [smile(7), smile(8)],
  };

  beforeEach(() => TestBed.configureTestingModule({ imports: [SmileArrangeComponent] }));

  it('renders every category and the uploaded section', () => {
    setup(sections);
    expect(sectionNames()).toEqual(['Faces', 'Animals', 'Uploaded smiles']);
  });

  it('leaves out the uploaded section when there are no uploaded smiles', () => {
    setup({ ...sections, uploaded: [] });
    expect(sectionNames()).toEqual(['Faces', 'Animals']);
  });

  it('moves a smile only within its own category', () => {
    setup(sections);

    fixture.componentInstance.move(1, { previousIndex: 0, currentIndex: 2 });

    expect(emitted.length).toBe(1);
    expect(emitted[0].categories[0].smiles.map(s => s.id)).toEqual([2, 3, 1]);
    expect(emitted[0].categories[1]).toBe(sections.categories[1]);
    expect(emitted[0].uploaded).toBe(sections.uploaded);
    expect(sections.categories[0].smiles.map(s => s.id)).toEqual([1, 2, 3]);
  });

  it('moves an uploaded smile', () => {
    setup(sections);

    fixture.componentInstance.move('uploaded', { previousIndex: 1, currentIndex: 0 });

    expect(emitted[0].uploaded.map(s => s.id)).toEqual([8, 7]);
    expect(emitted[0].categories).toBe(sections.categories);
  });

  it('emits nothing when a smile is dropped where it was', () => {
    setup(sections);

    fixture.componentInstance.move(1, { previousIndex: 1, currentIndex: 1 });

    expect(emitted).toEqual([]);
  });
});
