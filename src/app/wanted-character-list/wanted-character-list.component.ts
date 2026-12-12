import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { FormsModule } from '@angular/forms';
import { take } from 'rxjs';
import { WantedCharacterService } from '../services/wanted-character.service';
import { FactionService } from '../services/faction.service';
import { FactionSettingService } from '../services/faction-setting.service';
import { AuthService } from '../services/auth.service';
import { CharacterService } from '../services/character.service';
import { WantedCharacter } from '../models/WantedCharacter';
import { Faction } from '../models/Faction';
import { CharacterShort, CustomFieldsData, CustomFieldValue } from '../models/Character';
import { FieldTemplate } from '../models/FieldTemplate';
import { FieldDisplayComponent } from '../components/field-display/field-display.component';
import { UserInfoComponent } from '../components/user-info/user-info.component';
import { WantedCharacterCardSlotDirective } from '../components/wanted-character-card/wanted-character-card-slot.directive';

interface ProcessedField {
  fieldMachineName: string;
  fieldName: string;
  fieldValue: any;
  type: string;
  order: number;
}

@Component({
  selector: 'app-wanted-character-list',
  host: { class: 'pun-page' },
  standalone: true,
  imports: [RouterLink, FormsModule, FieldDisplayComponent, UserInfoComponent, WantedCharacterCardSlotDirective],
  templateUrl: './wanted-character-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './wanted-character-list.component.css',
})
export class WantedCharacterListComponent implements OnInit {
  private wantedCharacterService = inject(WantedCharacterService);
  private factionService = inject(FactionService);
  private factionSettingService = inject(FactionSettingService);
  private authService = inject(AuthService);
  private characterService = inject(CharacterService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  isAuthenticated = this.authService.isAuthenticated;
  currentUser = this.authService.currentUser;

  cardView = signal(true);
  filtersOpen = signal(false);
  selectedFactions: number[] = [];

  relationFilterInput = '';
  selectedRelations: CharacterShort[] = [];
  relationFilterActive = false;
  characterSuggestions = this.characterService.shortCharacterList;
  private relationSearchTimer: any = null;

  currentPage = 1;
  totalPages = this.wantedCharacterService.totalPages;

  list = this.wantedCharacterService.wantedCharacterList;
  treeList = this.wantedCharacterService.wantedCharacterTreeList;
  factions = this.factionService.wantedFactions;
  template = this.wantedCharacterService.template;

  filterableFields = computed(() =>
    this.template()
      .filter(f => ['short_text', 'dropdown', 'radiobox'].includes(f.content_field_type))
      .sort((a, b) => a.order - b.order)
  );

  customFieldFilters: Record<string, string> = {};
  autocompleteOptions: Record<string, string[]> = {};
  private autocompleteTimers: Record<string, any> = {};

  factionsHeader = computed(() => {
    const setting = this.factionSettingService.factionSettings()
      .find(s => s.level === 0 && s.parent_faction_id === null);
    return setting?.human_name ?? $localize`:@@wantedCharacterList.factions:Factions`;
  });

  groupedTreeList = computed(() => {
    const list = this.treeList();
    const groups: Faction[][] = [];
    let currentGroup: Faction[] | null = null;

    for (const faction of list) {
      if (faction.level === 0) {
        if (currentGroup) groups.push(currentGroup);
        currentGroup = [faction];
      } else if (currentGroup) {
        currentGroup.push(faction);
      }
    }
    if (currentGroup) groups.push(currentGroup);

    return groups;
  });

  ngOnInit() {
    this.wantedCharacterService.loadTreeList();
    this.wantedCharacterService.loadTemplate();
    this.factionService.loadWantedFactions();
    this.factionSettingService.load();
    this.route.queryParamMap.pipe(take(1)).subscribe(params => {
      const ids = params.getAll('relation_ids').map(Number).filter(n => !isNaN(n) && n > 0);
      const names = params.getAll('relation_names');
      if (ids.length > 0) {
        this.selectedRelations = ids.map((id, i) => ({
          id,
          name: names[i] ?? String(id),
          avatar: null
        }));
      }
      this.applyFilters();
    });
  }

  toggleFaction(id: number) {
    const index = this.selectedFactions.indexOf(id);
    if (index > -1) {
      this.selectedFactions.splice(index, 1);
    } else {
      this.selectedFactions.push(id);
    }
  }

  isFactionSelected(id: number): boolean {
    return this.selectedFactions.includes(id);
  }

  onRelationFilterInput(value: string) {
    this.relationFilterInput = value;
    clearTimeout(this.relationSearchTimer);
    if (value.length >= 2) {
      this.relationFilterActive = true;
      this.relationSearchTimer = setTimeout(() => {
        this.characterService.loadShortCharacterList(value);
      }, 300);
    } else {
      this.relationFilterActive = false;
      this.characterService.loadShortCharacterList('');
    }
  }

  selectRelationFilter(char: CharacterShort) {
    if (!this.selectedRelations.some(r => r.id === char.id)) {
      this.selectedRelations.push(char);
    }
    this.relationFilterInput = '';
    this.relationFilterActive = false;
    this.characterService.loadShortCharacterList('');
  }

  removeRelationFilter(id: number) {
    this.selectedRelations = this.selectedRelations.filter(r => r.id !== id);
  }

  applyFilters() {
    this.currentPage = 1;
    const queryParams: Record<string, any> = {};
    if (this.selectedRelations.length > 0) {
      queryParams['relation_ids'] = this.selectedRelations.map(r => r.id);
      queryParams['relation_names'] = this.selectedRelations.map(r => r.name);
    }
    this.router.navigate([], { queryParams, queryParamsHandling: 'replace' });
    this.loadPage();
  }

  prevPage() {
    if (this.currentPage > 1) {
      this.currentPage--;
      this.loadPage();
    }
  }

  nextPage() {
    if (this.currentPage < this.totalPages()) {
      this.currentPage++;
      this.loadPage();
    }
  }

  private loadPage() {
    const activeFilters: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.customFieldFilters)) {
      if (v !== '' && v != null) activeFilters[k] = v;
    }
    const relationIds = this.selectedRelations.map(r => r.id);
    this.wantedCharacterService.loadListPage({
      faction_ids: this.selectedFactions,
      page: this.currentPage,
      ...(Object.keys(activeFilters).length > 0 ? { custom_field_filters: activeFilters } : {}),
      ...(relationIds.length > 0 ? { relation_ids: relationIds } : {})
    });
  }

  selectAutocompleteOption(machineName: string, value: string) {
    this.customFieldFilters[machineName] = value;
    this.autocompleteOptions[machineName] = [];
  }

  onStringFilterInput(machineName: string, term: string) {
    clearTimeout(this.autocompleteTimers[machineName]);
    if (term.length < 2) {
      this.autocompleteOptions[machineName] = [];
      return;
    }
    this.autocompleteTimers[machineName] = setTimeout(() => {
      this.wantedCharacterService.autocompleteField(machineName, term).subscribe({
        next: (results) => { this.autocompleteOptions[machineName] = results; },
        error: () => {}
      });
    }, 250);
  }

  getSelectOptions(field: FieldTemplate): { id: string; label: string }[] {
    return Object.entries(field.options ?? {})
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([id, label]) => ({ id, label }));
  }

  expandedCards = signal<Set<number>>(new Set());

  isExpanded(id: number): boolean {
    return this.expandedCards().has(id);
  }

  expandCard(id: number) {
    this.expandedCards.update(s => new Set(s).add(id));
  }

  collapseCard(id: number) {
    this.expandedCards.update(s => { const n = new Set(s); n.delete(id); return n; });
  }

  factionsString(wc: WantedCharacter): string {
    return (wc.factions ?? []).map(f => f.name).join(', ');
  }

  claimWantedCharacter(wc: WantedCharacter) {
    this.wantedCharacterService.createClaimRecord(wc.id).subscribe({
      next: () => this.loadPage(),
      error: (err) => console.error('Failed to claim wanted character', err)
    });
  }

  revokeClaimRecord(wc: WantedCharacter) {
    if (!wc.claim_record) return;
    this.wantedCharacterService.revokeClaimRecord(wc.claim_record.id).subscribe({
      next: () => this.loadPage(),
      error: (err) => console.error('Failed to revoke claim', err)
    });
  }

  canRevoke(wc: WantedCharacter): boolean {
    const record = wc.claim_record;
    if (!record) return false;
    const userId = this.currentUser()?.id;
    if (userId && userId === record.claim_author_id) return true;
    if (record.is_guest && record.guest_hash) {
      return this.getCookieValue(`claim_hash_${record.guest_hash}`) !== null;
    }
    return false;
  }

  private getCookieValue(name: string): string | null {
    const match = document.cookie.split('; ').find(c => c.startsWith(name + '='));
    return match ? match.split('=')[1] : null;
  }

  getFields(wc: WantedCharacter): ProcessedField[] {
    const data: CustomFieldsData = wc.custom_fields;
    if (!data?.field_config) return [];

    return data.field_config
      .map((config: FieldTemplate) => {
        const customField: CustomFieldValue | undefined = data.custom_fields?.[config.machine_field_name];
        let fieldValue: any = '';

        if (customField) {
          let content = customField.content;
          if (config.content_field_type === 'dropdown' || config.content_field_type === 'radiobox') {
            fieldValue = content?.value ?? '';
          } else {
            if (content !== null && content !== undefined && typeof content === 'object') {
              content = 'content' in content ? (content as any).content : '';
            }
            fieldValue = config.content_field_type === 'long_text'
              ? (customField.content_html || (content != null ? String(content) : ''))
              : content;
          }
        }

        return {
          fieldMachineName: config.machine_field_name,
          fieldName: config.human_field_name,
          fieldValue: fieldValue ?? '',
          type: config.content_field_type,
          order: config.order
        };
      })
      .sort((a, b) => a.order - b.order);
  }
}
