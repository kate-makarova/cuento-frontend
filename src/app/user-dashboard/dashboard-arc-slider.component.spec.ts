import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DashboardArcSliderComponent } from './dashboard-arc-slider.component';
import { DashboardArc } from '../models/UserDashboard';

describe('DashboardArcSliderComponent', () => {
  let fixture: ComponentFixture<DashboardArcSliderComponent>;

  const war: DashboardArc = {
    id: 3, title: 'War', description: 'The long war', image_url: '/img/war.png',
    total_scenes: 5, open_scenes: 2, game_masters: ['admin', 'kate'],
  };
  const peace: DashboardArc = {
    id: 4, title: 'Peace', description: null, image_url: null, total_scenes: 0, open_scenes: 0, game_masters: [],
  };

  function create(arcs: DashboardArc[]) {
    TestBed.configureTestingModule({ imports: [DashboardArcSliderComponent], providers: [provideRouter([])] });
    fixture = TestBed.createComponent(DashboardArcSliderComponent);
    fixture.componentRef.setInput('arcs', arcs);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const cards = () => Array.from(el().querySelectorAll('.dashboard-arc-card')) as HTMLElement[];
  const text = (node: Element | null) => node?.textContent!.replace(/\s+/g, ' ').trim();

  it('shows a hero card per arc linking to the arc, with image, description, scene counts and GMs', () => {
    create([war, peace]);

    const [first, second] = cards();
    expect(first.getAttribute('href')).toBe('/arc/3');
    expect(first.querySelector('.dashboard-arc-image')!.getAttribute('src')).toBe('/img/war.png');
    expect(text(first.querySelector('.dashboard-arc-title'))).toBe('War');
    expect(text(first.querySelector('.dashboard-arc-description'))).toBe('The long war');
    expect(text(first.querySelector('.dashboard-arc-stats'))).toBe('Scenes: 5 Open: 2');
    expect(text(first.querySelector('.dashboard-arc-gms'))).toBe('GMs: admin, kate');

    expect(second.querySelector('.dashboard-arc-image')).toBeNull();
    expect(second.querySelector('.dashboard-arc-description')).toBeNull();
    expect(second.querySelector('.dashboard-arc-gms')).toBeNull();
  });

  it('shows the arrows only when there is more than one arc', () => {
    create([war]);
    expect(el().querySelector('.dashboard-arcs-nav')).toBeNull();
  });

  it('scrolls the track by most of its width with the arrows', () => {
    create([war, peace]);
    const track = el().querySelector('.dashboard-arcs-track') as HTMLElement;
    const scrollBy = spyOn(track, 'scrollBy');
    const [prev, next] = Array.from(el().querySelectorAll('.dashboard-arcs-button')) as HTMLButtonElement[];

    next.click();
    prev.click();

    const lefts = scrollBy.calls.allArgs().map(args => (args[0] as ScrollToOptions).left!);
    expect(lefts[0]).toBeCloseTo(track.clientWidth * 0.9);
    expect(lefts[1]).toBeCloseTo(-track.clientWidth * 0.9);
  });
});
