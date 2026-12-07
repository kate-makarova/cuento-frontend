import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { AdminWorkflowEditComponent } from './admin-workflow-edit.component';
import { ApiService } from '../../services/api.service';
import { Workflow } from '../../models/Workflow';

describe('AdminWorkflowEditComponent', () => {
  let fixture: ComponentFixture<AdminWorkflowEditComponent>;
  let component: AdminWorkflowEditComponent;
  let api: jasmine.SpyObj<ApiService>;

  async function setup(routeId: string, workflows: Workflow[] = []): Promise<void> {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post']);
    api.get.and.returnValue(of(workflows) as any);
    api.post.and.returnValue(of({}) as any);

    await TestBed.configureTestingModule({
      imports: [AdminWorkflowEditComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: routeId }) } } },
        { provide: Router, useValue: jasmine.createSpyObj<Router>('Router', ['navigate']) },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminWorkflowEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const select = (name: string) => el().querySelector(`select[name="${name}"]`) as HTMLSelectElement | null;
  const optionLabels = (name: string) => Array.from(select(name)!.options).map(o => o.textContent!.trim());

  async function chooseEvent(value: string): Promise<void> {
    const eventSelect = select('event_name')!;
    eventSelect.value = value;
    eventSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function savedBody(): Record<string, unknown> {
    return api.post.calls.mostRecent().args[1] as Record<string, unknown>;
  }

  describe('new workflow', () => {
    beforeEach(() => setup('new'));

    it('offers the three new status triggers', () => {
      expect(Array.from(select('event_name')!.options).map(o => o.value)).toEqual([
        'TopicFull', 'TopicStatusChanged', 'EpisodeStatusChanged', 'WantedCharacterStatusChanged', 'CharacterStatusChanged',
      ]);
    });

    it('shows no status filter for Topic Full', () => {
      expect(select('old_status')).toBeNull();
      expect(select('new_status')).toBeNull();
    });

    const cases: { event: string; statuses: string[] }[] = [
      { event: 'TopicStatusChanged', statuses: ['Active', 'Inactive'] },
      { event: 'EpisodeStatusChanged', statuses: ['Active', 'Inactive', 'Finished'] },
      { event: 'WantedCharacterStatusChanged', statuses: ['Active', 'Inactive'] },
      { event: 'CharacterStatusChanged', statuses: ['Active', 'Inactive', 'Pending', 'Declined'] },
    ];
    for (const { event, statuses } of cases) {
      it(`shows old and new status choices for ${event}`, async () => {
        await chooseEvent(event);
        expect(optionLabels('old_status')).toEqual(['Any', ...statuses]);
        expect(optionLabels('new_status')).toEqual(['Any', ...statuses]);
      });
    }

    it('clears the chosen statuses when the trigger changes', async () => {
      await chooseEvent('EpisodeStatusChanged');
      component.oldStatus.set(0);
      component.newStatus.set(2);
      await chooseEvent('WantedCharacterStatusChanged');
      expect(component.oldStatus()).toBeNull();
      expect(component.newStatus()).toBeNull();
      expect(select('new_status')!.selectedOptions[0].textContent!.trim()).toBe('Any');
    });

    it('saves both statuses for a status trigger', async () => {
      await chooseEvent('CharacterStatusChanged');
      component.oldStatus.set(2);
      component.newStatus.set(3);
      component.save();
      expect(api.post).toHaveBeenCalledWith('admin/workflow/create', jasmine.anything());
      expect(savedBody()['event_name']).toBe('CharacterStatusChanged');
      expect(savedBody()['event_config']).toEqual({ old_status: 2, new_status: 3 });
    });

    it('saves "any" as null', async () => {
      await chooseEvent('EpisodeStatusChanged');
      component.save();
      expect(savedBody()['event_config']).toEqual({ old_status: null, new_status: null });
    });

    it('saves no event config for Topic Full', () => {
      component.save();
      expect(savedBody()['event_config']).toBeNull();
    });
  });

  describe('existing workflow', () => {
    const workflow: Workflow = {
      id: 5,
      event_name: 'WantedCharacterStatusChanged',
      subforum_ids: '3,7',
      handler_function: 'MoveTopic',
      config: { target_subforum_id: 9 },
      event_config: { old_status: 1, new_status: 0 },
    };

    beforeEach(() => setup('5', [workflow]));

    it('loads the trigger and its statuses', () => {
      expect(select('event_name')!.value).toBe('WantedCharacterStatusChanged');
      expect(select('old_status')!.selectedOptions[0].textContent!.trim()).toBe('Inactive');
      expect(select('new_status')!.selectedOptions[0].textContent!.trim()).toBe('Active');
    });

    it('saves changes to the same workflow', () => {
      component.save();
      expect(api.post).toHaveBeenCalledWith('admin/workflow/update/5', jasmine.anything());
      expect(savedBody()['event_config']).toEqual({ old_status: 1, new_status: 0 });
      expect(savedBody()['config']).toEqual({ target_subforum_id: 9 });
    });
  });

  describe('workflow saved before old_status existed', () => {
    beforeEach(() => setup('6', [{
      id: 6, event_name: 'TopicStatusChanged', subforum_ids: '3', handler_function: 'MoveTopic',
      config: { target_subforum_id: 4 }, event_config: { new_status: 1 },
    }]));

    it('loads with "any" old status', () => {
      expect(select('old_status')!.selectedOptions[0].textContent!.trim()).toBe('Any');
      expect(select('new_status')!.selectedOptions[0].textContent!.trim()).toBe('Inactive');
    });
  });
});
