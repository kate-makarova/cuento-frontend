import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ChronologyEventItemComponent } from './chronology-event-item.component';
import { ChronologyEvent } from '../../models/Chronology';
import { makeChronologyEvent } from '../../services/chronology.testing';

/** Hosts one item in a list, holding the open groups the way the timeline does. */
@Component({
  standalone: true,
  imports: [ChronologyEventItemComponent],
  template: `<ol>
    <li appChronologyEventItem [event]="event()" [editMode]="editMode()" [openGroups]="openGroups()"
        (toggle)="toggle($event)" (addNested)="nestedIn.set($event.id)" (edit)="edited.set($event.id)"></li>
  </ol>`,
})
class HostComponent {
  event = signal<ChronologyEvent>(makeChronologyEvent(1));
  editMode = signal(false);
  openGroups = signal<ReadonlySet<number>>(new Set());
  nestedIn = signal<number | null>(null);
  edited = signal<number | null>(null);

  toggle(id: number) {
    const next = new Set(this.openGroups());
    if (!next.delete(id)) next.add(id);
    this.openGroups.set(next);
  }
}

describe('ChronologyEventItemComponent', () => {
  const war = makeChronologyEvent(7, {
    is_event_group: true,
    title: 'War',
    description_html: '<p>Long war</p>',
    children: [
      makeChronologyEvent(8, { title: 'Skirmish', level: 1, parent_event_group: 7 }),
      makeChronologyEvent(9, {
        title: 'Siege', level: 1, parent_event_group: 7, is_event_group: true,
        children: [makeChronologyEvent(10, { title: 'Breach', level: 2, parent_event_group: 9 })],
      }),
    ],
  });

  function setup(event: ChronologyEvent, editMode = false) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.event.set(event);
    fixture.componentInstance.editMode.set(editMode);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const click = (selector: string) => {
      (el.querySelector(selector) as HTMLElement).click();
      fixture.detectChanges();
    };
    return { fixture, el, click };
  }

  it('shows an event with its title and description', () => {
    const { el } = setup(makeChronologyEvent(1, { title: 'Founding' }));
    expect(el.querySelector('.chronology-event-title')!.textContent).toContain('Founding');
    expect(el.querySelector('.chronology-event-description')!.textContent).toContain('About 1');
    expect(el.querySelector('.chronology-group')).toBeNull();
  });

  it('shows a group collapsed, with only its title and date', () => {
    const { el } = setup(war);
    expect(el.querySelector('.chronology-group-header')!.textContent).toContain('War');
    expect(el.querySelector('.chronology-event-date')!.textContent).toContain('May 7, 1200');
    expect(el.querySelector('.chronology-group')!.classList).toContain('closed');
    expect(el.querySelector('.chronology-group-content')).toBeNull();
    expect(el.textContent).not.toContain('Skirmish');
  });

  it('expands a group to show its description and events, with nested groups collapsed', () => {
    const { el, click } = setup(war);
    click('.chronology-group-header');

    expect(el.querySelector('.chronology-group')!.classList).toContain('open');
    expect(el.querySelector('.chronology-group-header')!.getAttribute('aria-expanded')).toBe('true');
    expect(el.textContent).toContain('Long war');
    expect(el.textContent).toContain('Skirmish');
    expect(el.textContent).toContain('Siege');
    expect(el.textContent).not.toContain('Breach');

    click('.chronology-nested .chronology-group-header');
    expect(el.textContent).toContain('Breach');

    click('.chronology-group-header');
    expect(el.querySelector('.chronology-group-content')).toBeNull();
  });

  it('says when a group has no events', () => {
    const { el, click } = setup(makeChronologyEvent(7, { is_event_group: true }));
    click('.chronology-group-header');
    expect(el.querySelector('.chronology-group-empty')).not.toBeNull();
  });

  it('shows no actions outside edit mode', () => {
    const { el, click } = setup(war);
    click('.chronology-group-header');
    expect(el.querySelector('.chronology-event-actions')).toBeNull();
  });

  it('offers "Add nested event" on groups only, in edit mode, passing up nested actions', () => {
    const { fixture, el, click } = setup(war, true);
    click('.chronology-group-header');

    expect(el.querySelectorAll('.chronology-add-nested').length).toBe(2); // War and Siege, not Skirmish
    click('.chronology-nested .chronology-add-nested');
    expect(fixture.componentInstance.nestedIn()).toBe(9);

    click('.chronology-nested .chronology-event-edit');
    expect(fixture.componentInstance.edited()).toBe(8);
  });
});
