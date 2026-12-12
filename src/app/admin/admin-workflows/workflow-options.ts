export interface StatusOption {
  value: number;
  label: string;
}

export const EVENT_OPTIONS = [
  { value: 'TopicFull', label: $localize`:@@admin.workflows.event.topicFull:Topic Full` },
  { value: 'TopicStatusChanged', label: $localize`:@@admin.workflows.event.topicStatusChanged:Topic Status Changed` },
  { value: 'EpisodeStatusChanged', label: $localize`:@@admin.workflows.event.episodeStatusChanged:Scene Status Changed` },
  { value: 'WantedCharacterStatusChanged', label: $localize`:@@admin.workflows.event.wantedCharacterStatusChanged:Wanted Character Status Changed` },
  { value: 'CharacterStatusChanged', label: $localize`:@@admin.workflows.event.characterStatusChanged:Character Sheet Status Changed` },
] as const;

export const HANDLER_OPTIONS = [
  { value: 'MoveTopic', label: $localize`:@@admin.workflows.handler.moveTopic:Move Topic` },
] as const;

const ACTIVE: StatusOption = { value: 0, label: $localize`:@@admin.workflows.status.active:Active` };
const INACTIVE: StatusOption = { value: 1, label: $localize`:@@admin.workflows.status.inactive:Inactive` };

// Status values per trigger, matching the backend enums (TopicStatus, EpisodeStatus,
// WantedCharacterStatus, CharacterStatus). Triggers missing here take no status filter.
export const STATUS_OPTIONS_BY_EVENT: Readonly<Record<string, readonly StatusOption[]>> = {
  TopicStatusChanged: [ACTIVE, INACTIVE],
  EpisodeStatusChanged: [ACTIVE, INACTIVE, { value: 2, label: $localize`:@@admin.workflows.status.finished:Finished` }],
  WantedCharacterStatusChanged: [ACTIVE, INACTIVE],
  CharacterStatusChanged: [
    ACTIVE,
    INACTIVE,
    { value: 2, label: $localize`:@@admin.workflows.status.pending:Pending` },
    { value: 3, label: $localize`:@@admin.workflows.status.declined:Declined` },
  ],
};
