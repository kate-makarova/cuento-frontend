import {Component, computed, DestroyRef, inject, OnInit, signal, ChangeDetectionStrategy} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ActivatedRoute, ParamMap, Router, RouterLink} from '@angular/router';
import {EpisodeFilterRequest} from '../models/Episode';
import {CharacterShort} from '../models/Character';
import {FieldTemplate} from '../models/FieldTemplate';
import {FormsModule} from '@angular/forms';
import {TopicStatus} from '../models/Topic';
import {EpisodeService} from '../services/episode.service';
import {CharacterService} from '../services/character.service';
import {FactionService} from '../services/faction.service';
import {FactionSettingService} from '../services/faction-setting.service';
import {debounceTime, distinctUntilChanged, forkJoin, Subject} from 'rxjs';
import {Faction} from '../models/Faction';

const FIXED_COLUMNS = [
  { key: 'name', label: $localize`:@@episodelist.topicTitle:Topic Title` },
  { key: 'subforum_name', label: $localize`:@@episodelist.subforum:Subforum` },
  { key: 'topic_status', label: $localize`:@@episodelist.status:Status` },
  { key: 'last_post_date', label: $localize`:@@episodelist.dateLastPost:Last Post Date` },
  { key: 'characters', label: $localize`:@@episodelist.characters:Characters` }];

const DEFAULT_COLUMNS = ['name', 'subforum_name', 'topic_status', 'last_post_date', 'characters'];

// Order-independent key of a set of query params, to recognise the URL this component wrote itself.
function paramsKey(entries: [string, string][]): string {
  return entries.map(([k, v]) => `${k}=${v}`).sort().join('&');
}

function list(value: string | null): string[] {
  return value ? value.split(',').filter(v => v !== '') : [];
}

function idList(value: string | null): number[] {
  return list(value).map(Number).filter(n => !isNaN(n));
}

@Component({
  selector: 'app-episode-list',
  host: { class: 'pun-page' },
  imports: [RouterLink, FormsModule],
  templateUrl: './episode-list.component.html',
  styleUrl: './episode-list.component.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
})
export class EpisodeListComponent implements OnInit {
  protected episodeService = inject(EpisodeService);
  protected characterService = inject(CharacterService);
  protected factionService = inject(FactionService);
  private factionSettingService = inject(FactionSettingService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  // Key of the query params this component last wrote, so its own navigation does not reload the list.
  private writtenParamsKey: string | null = null;

  protected currentPage: number = 1;
  protected totalPages: number = 1;
  protected topics = this.episodeService.episodeListPage;
  protected episodeTemplate = this.episodeService.episodeTemplate;
  protected selectedCharacters: CharacterShort[] = [];
  protected selectedSubforums: number[] = [];
  protected selectedFactions: number[] = [];
  protected searchQuery: string = '';
  protected characterSearchQuery: string = '';
  protected subforums = this.episodeService.subforumList;
  protected characterSuggestions = this.characterService.shortCharacterList;
  protected factions = this.factionService.factions;
  protected order = signal<string[]>([]);
  protected filtersOpen = signal(false);

  protected filterableFields = computed(() =>
    this.episodeTemplate()
      .filter(f => ['short_text', 'dropdown', 'radiobox'].includes(f.content_field_type))
      .sort((a, b) => a.order - b.order)
  );

  protected customFieldFilters: Record<string, string> = {};
  protected autocompleteOptions: Record<string, string[]> = {};
  private autocompleteTimers: Record<string, any> = {};

  protected visibleColumns = signal<string[]>(DEFAULT_COLUMNS);

  protected allColumns = computed(() => [
    ...FIXED_COLUMNS,
    ...this.episodeTemplate()
      .filter(f => !['long_text', 'image', 'cropped_image'].includes(f.content_field_type))
      .map(f => ({ key: f.machine_field_name, label: f.human_field_name }))
  ]);

  private characterSearchTerms = new Subject<string>();

  protected factionsHeader = computed(() => {
    const setting = this.factionSettingService.factionSettings()
      .find(s => s.level === 0 && s.parent_faction_id === null);
    return setting?.human_name ?? $localize`:@@episodelist.factions:Фракции участников`;
  });

  constructor() {
    this.episodeService.loadSubforumList();
    this.episodeService.loadEpisodeTemplate();
    this.factionService.loadFactions();
    this.factionSettingService.load();
  }

  public ngOnInit(): void {
    this.characterSearchTerms.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(term => {
      this.characterService.loadShortCharacterList(term);
    });

    this.route.queryParamMap.pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(params => this.onQueryParams(params));
  }

  // The URL is the source of truth for filters, page, order and columns: any change to it,
  // including links to this page while it is open, reloads the list.
  private onQueryParams(params: ParamMap): void {
    if (paramsKey(params.keys.map(k => [k, params.get(k)!])) === this.writtenParamsKey) {
      return;
    }

    this.selectedSubforums = idList(params.get('subforums'));
    this.selectedFactions = idList(params.get('factions'));
    this.currentPage = parseInt(params.get('page') ?? '', 10) || 1;
    this.order.set(list(params.get('order')));
    this.visibleColumns.set(params.has('columns') ? list(params.get('columns')) : DEFAULT_COLUMNS);

    const characterIds = idList(params.get('characters'));
    if (characterIds.length === 0) {
      this.selectedCharacters = [];
      this.applyFilters();
      return;
    }
    forkJoin(characterIds.map(id => this.characterService.loadCharacter(id))).subscribe(characters => {
      this.selectedCharacters = characters.map(c => ({ id: c.id, name: c.name, avatar: c.avatar ?? '' }));
      this.applyFilters();
    });
  }

  protected isSubforumSelected(id: number): boolean {
    return this.selectedSubforums.includes(id);
  }

  protected isFactionSelected(id: number): boolean {
    return this.selectedFactions.includes(id);
  }

  protected isColumnVisible(key: string): boolean {
    return this.visibleColumns().includes(key);
  }

  protected toggleColumn(key: string): void {
    this.visibleColumns.update(cols =>
      cols.includes(key) ? cols.filter(c => c !== key) : [...cols, key]
    );
    this.updateUrlParams();
  }

  protected toggleForum(id: number): void {
    const index = this.selectedSubforums.indexOf(id);
    if (index > -1) {
      this.selectedSubforums.splice(index, 1);
    } else {
      this.selectedSubforums.push(id);
    }
  }

  protected onSearchChange() {
    this.characterSearchTerms.next(this.characterSearchQuery);
  }

  protected selectCharacter(character: CharacterShort) {
    if (!this.selectedCharacters.find(c => c.id === character.id)) {
      this.selectedCharacters.push(character);
    }
    this.characterSearchQuery = '';
    this.characterService.loadShortCharacterList('');
  }

  protected removeChar(id: number) {
    const index = this.selectedCharacters.findIndex(c => c.id === id);
    if (index > -1) {
      this.selectedCharacters.splice(index, 1);
    }
  }

  protected toggleGroup(faction: Faction) {
    const index = this.selectedFactions.indexOf(faction.id);
    if (index > -1) {
      this.selectedFactions.splice(index, 1);
    } else {
      this.selectedFactions.push(faction.id);
    }
  }

  protected setOrder(col: string): void {
    this.order.update(current => {
      const withoutCol = current.filter(o => o !== col && o !== '-' + col);
      if (current.includes(col)) {
        return [...withoutCol, '-' + col];
      } else if (current.includes('-' + col)) {
        return withoutCol;
      } else {
        return [...withoutCol, col];
      }
    });
    this.currentPage = 1;
    this.applyFilters();
  }

  protected orderIcon(col: string): string {
    const current = this.order();
    if (current.includes(col)) return '▲';
    if (current.includes('-' + col)) return '▼';
    return '⇅';
  }

  protected selectAutocompleteOption(machineName: string, value: string) {
    this.customFieldFilters[machineName] = value;
    this.autocompleteOptions[machineName] = [];
  }

  protected onStringFilterInput(machineName: string, term: string) {
    clearTimeout(this.autocompleteTimers[machineName]);
    if (term.length < 2) {
      this.autocompleteOptions[machineName] = [];
      return;
    }
    this.autocompleteTimers[machineName] = setTimeout(() => {
      this.episodeService.autocompleteField(machineName, term).subscribe({
        next: (results) => { this.autocompleteOptions[machineName] = results; },
        error: () => {}
      });
    }, 250);
  }

  protected getSelectOptions(field: FieldTemplate): { id: string; label: string }[] {
    return Object.entries(field.options ?? {})
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([id, label]) => ({ id, label }));
  }

  protected applyFilters() {
    const activeFilters: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.customFieldFilters)) {
      if (v !== '' && v != null) activeFilters[k] = v;
    }
    const request: EpisodeFilterRequest = {
      subforum_ids: this.selectedSubforums,
      character_ids: this.selectedCharacters.map(c => c.id),
      faction_ids: this.selectedFactions,
      page: this.currentPage,
      order: this.order(),
      ...(Object.keys(activeFilters).length > 0 ? { custom_field_filters: activeFilters } : {})
    };

    this.updateUrlParams();
    this.episodeService.loadEpisodeListPage(this.currentPage, request);
  }

  private updateUrlParams(): void {
    const queryParams: Record<string, string | number> = {};

    if (this.selectedSubforums.length > 0) {
      queryParams['subforums'] = this.selectedSubforums.join(',');
    }
    if (this.selectedCharacters.length > 0) {
      queryParams['characters'] = this.selectedCharacters.map(c => c.id).join(',');
    }
    if (this.selectedFactions.length > 0) {
      queryParams['factions'] = this.selectedFactions.join(',');
    }
    if (this.currentPage > 1) {
      queryParams['page'] = this.currentPage;
    }
    if (this.order().length > 0) {
      queryParams['order'] = this.order().join(',');
    }
    queryParams['columns'] = this.visibleColumns().join(',');

    this.writtenParamsKey = paramsKey(Object.entries(queryParams).map(([k, v]) => [k, String(v)]));
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      replaceUrl: true
    });
  }

  protected readonly TopicStatus = TopicStatus;
}
