import {
  DEFAULT_PARTY_TRACK_DISPLAY_SETTINGS,
  DEFAULT_PROJECT_SETTINGS,
  DEFAULT_SESSION_STATE,
  PartyTrackDisplaySettings,
  ProjectFile,
  ProjectGroupSettings,
  ProjectSessionState,
  ProjectSettings,
  ProjectTrackSettings,
  SavedProjectGroup,
  SavedProjectItem,
  SavedProjectTrack,
  SavedProjectCollection,
} from '@core/types/project';
import { LOUDNESS_ALGORITHM_VERSION, type TrackLoudnessStatus } from '@core/types/track';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  data: ProjectFile | null;
}

const isObject = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const isArray = (value: unknown): value is unknown[] => {
  return Array.isArray(value);
};

const isString = (value: unknown): value is string => {
  return typeof value === 'string';
};

const isNumber = (value: unknown): value is number => {
  return typeof value === 'number' && !isNaN(value);
};

const isBoolean = (value: unknown): value is boolean => {
  return typeof value === 'boolean';
};

const validatePartyCustomizationSettings = (
  raw: unknown,
  warnings: string[],
): Record<string, unknown> | undefined => {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (!isObject(raw) || isArray(raw)) {
    warnings.push('Invalid partyCustomizationSettings, omitting');
    return undefined;
  }
  try {
    return JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
  } catch {
    warnings.push('Invalid partyCustomizationSettings, omitting');
    return undefined;
  }
};

const validatePartyTrackDisplay = (raw: unknown, warnings: string[]): PartyTrackDisplaySettings => {
  if (!isObject(raw)) {
    warnings.push('Invalid partyTrackDisplay, using defaults');
    return { ...DEFAULT_PARTY_TRACK_DISPLAY_SETTINGS };
  }
  const enabled = isBoolean(raw.stripLeadingCharsEnabled) ? raw.stripLeadingCharsEnabled : false;
  let count = 0;
  if (isNumber(raw.stripLeadingCharsCount) && isFinite(raw.stripLeadingCharsCount)) {
    count = Math.max(0, Math.floor(raw.stripLeadingCharsCount));
  } else if (raw.stripLeadingCharsCount !== undefined) {
    warnings.push('Invalid stripLeadingCharsCount in partyTrackDisplay, using 0');
  }
  let mode: PartyTrackDisplaySettings['stripLeadingCharsMode'] = 'count';
  if (raw.stripLeadingCharsMode === 'untilDelimiter') {
    mode = 'untilDelimiter';
  } else if (raw.stripLeadingCharsMode !== undefined && raw.stripLeadingCharsMode !== 'count') {
    warnings.push('Invalid stripLeadingCharsMode in partyTrackDisplay, using count');
  }
  let delimiter = DEFAULT_PARTY_TRACK_DISPLAY_SETTINGS.stripLeadingCharsDelimiter;
  if (typeof raw.stripLeadingCharsDelimiter === 'string') {
    delimiter =
      raw.stripLeadingCharsDelimiter.length > 0
        ? raw.stripLeadingCharsDelimiter.slice(0, 1)
        : DEFAULT_PARTY_TRACK_DISPLAY_SETTINGS.stripLeadingCharsDelimiter;
  } else if (raw.stripLeadingCharsDelimiter !== undefined) {
    warnings.push('Invalid stripLeadingCharsDelimiter in partyTrackDisplay, using space');
  }
  return {
    stripLeadingCharsEnabled: enabled,
    stripLeadingCharsMode: mode,
    stripLeadingCharsCount: count,
    stripLeadingCharsDelimiter: delimiter,
  };
};

const isValidActionAfterTrack = (value: unknown): boolean => {
  return value === 'next' || value === 'pauseAndNext' || value === 'pause';
};

const VALID_LOUDNESS_STATUSES: TrackLoudnessStatus[] = ['ok', 'pending', 'error'];

const validateTrackLoudness = (
  loudness: unknown,
  trackId: string,
  errors: string[],
  warnings: string[],
): boolean => {
  if (loudness === undefined) {
    return true;
  }

  if (!isObject(loudness)) {
    errors.push(`Track ${trackId} has invalid loudness`);
    return false;
  }

  if (
    !isString(loudness.status) ||
    !VALID_LOUDNESS_STATUSES.includes(loudness.status as TrackLoudnessStatus)
  ) {
    errors.push(`Track ${trackId} has invalid loudness status`);
    return false;
  }

  const numericFields = [
    'integratedLufs',
    'lraLowLufs',
    'lraLu',
    'truePeakDb',
    'trackGainDb',
    'manualGainDb',
    'manualCompressionStrength',
    'fileMtime',
  ] as const;
  for (const field of numericFields) {
    if (loudness[field] !== undefined && !isNumber(loudness[field])) {
      errors.push(`Track ${trackId} loudness.${field} must be a number`);
      return false;
    }
  }

  if (loudness.errorMessage !== undefined && !isString(loudness.errorMessage)) {
    errors.push(`Track ${trackId} loudness.errorMessage must be a string`);
    return false;
  }

  if (
    loudness.algorithmVersion !== undefined &&
    loudness.algorithmVersion !== LOUDNESS_ALGORITHM_VERSION
  ) {
    warnings.push(
      `Track ${trackId} loudness.algorithmVersion mismatch; loudness will be rescanned on load`,
    );
  }

  return true;
};

const validateSavedTrack = (
  item: unknown,
  errors: string[],
  warnings: string[],
): item is SavedProjectTrack => {
  if (!isObject(item)) {
    errors.push('Track item is not an object');
    return false;
  }

  if (item.type !== 'track') {
    errors.push(`Expected track type, got: ${JSON.stringify(item.type) ?? typeof item.type}`);
    return false;
  }

  if (!isString(item.id) || item.id.length === 0) {
    errors.push('Track missing valid id');
    return false;
  }

  if (!isString(item.path) || item.path.length === 0) {
    errors.push(`Track ${item.id} missing valid path`);
    return false;
  }

  if (!isString(item.name)) {
    errors.push(`Track ${item.id} missing valid name`);
    return false;
  }

  if (item.duration !== undefined && !isNumber(item.duration)) {
    errors.push(`Track ${item.id} has invalid duration`);
    return false;
  }

  if (!validateTrackLoudness(item.loudness, item.id, errors, warnings)) {
    return false;
  }

  return true;
};

const validateSavedGroup = (item: unknown, errors: string[]): item is SavedProjectGroup => {
  if (!isObject(item)) {
    errors.push('Group item is not an object');
    return false;
  }

  if (item.type !== 'group') {
    errors.push(`Expected group type, got: ${JSON.stringify(item.type) ?? typeof item.type}`);
    return false;
  }

  if (!isString(item.id) || item.id.length === 0) {
    errors.push('Group missing valid id');
    return false;
  }

  if (!isString(item.name)) {
    errors.push(`Group ${item.id} missing valid name`);
    return false;
  }

  if (!isArray(item.items)) {
    errors.push(`Group ${item.id} missing items array`);
    return false;
  }

  for (const childId of item.items) {
    if (!isString(childId)) {
      errors.push(`Group ${item.id} has invalid child id`);
      return false;
    }
  }

  return true;
};

const validateSavedItem = (
  item: unknown,
  errors: string[],
  warnings: string[],
): item is SavedProjectItem => {
  if (!isObject(item)) {
    errors.push('Item is not an object');
    return false;
  }

  if (item.type === 'track') {
    return validateSavedTrack(item, errors, warnings);
  } else if (item.type === 'group') {
    return validateSavedGroup(item, errors);
  } else {
    errors.push(`Unknown item type: ${JSON.stringify(item.type) ?? typeof item.type}`);
    return false;
  }
};

const validateSavedItemGraph = (
  items: SavedProjectItem[],
  rootItems: string[],
  collectionId: string,
  errors: string[],
): void => {
  const itemsById = new Map(items.map((item) => [item.id, item]));
  if (itemsById.size !== items.length) {
    errors.push(`Collection ${collectionId} has duplicate item ids`);
    return;
  }
  if (new Set(rootItems).size !== rootItems.length || rootItems.some((id) => !itemsById.has(id))) {
    errors.push(`Collection ${collectionId} has invalid root item references`);
    return;
  }

  const parentCounts = new Map<string, number>();
  rootItems.forEach((id) => parentCounts.set(id, 1));
  for (const item of items) {
    if (item.type !== 'group') continue;
    if (new Set(item.items).size !== item.items.length) {
      errors.push(`Collection ${collectionId} group ${item.id} has duplicate children`);
      return;
    }
    for (const childId of item.items) {
      if (!itemsById.has(childId)) {
        errors.push(
          `Collection ${collectionId} group ${item.id} references missing item ${childId}`,
        );
        return;
      }
      const count = (parentCounts.get(childId) ?? 0) + 1;
      if (count > 1) {
        errors.push(`Collection ${collectionId} item ${childId} has multiple parents`);
        return;
      }
      parentCounts.set(childId, count);
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string): boolean => {
    if (visiting.has(id)) return false;
    if (visited.has(id)) return true;
    const item = itemsById.get(id);
    if (!item) return false;
    visiting.add(id);
    const isValid = item.type !== 'group' || item.items.every(visit);
    visiting.delete(id);
    if (isValid) visited.add(id);
    return isValid;
  };
  if (rootItems.some((id) => !visit(id))) {
    errors.push(`Collection ${collectionId} contains a group cycle`);
    return;
  }
  if (visited.size !== items.length || [...itemsById.keys()].some((id) => !parentCounts.has(id))) {
    errors.push(`Collection ${collectionId} contains unreachable items`);
  }
};

const validateSettings = (settings: unknown, warnings: string[]): ProjectSettings => {
  const result = { ...DEFAULT_PROJECT_SETTINGS };

  if (!isObject(settings)) {
    warnings.push('Settings is not an object, using defaults');
    return result;
  }

  if (isNumber(settings.defaultPauseBetweenTracks)) {
    result.defaultPauseBetweenTracks = settings.defaultPauseBetweenTracks;
  } else if (settings.defaultPauseBetweenTracks !== undefined) {
    warnings.push('Invalid defaultPauseBetweenTracks, using default');
  }

  if (isValidActionAfterTrack(settings.defaultActionAfterTrack)) {
    result.defaultActionAfterTrack =
      settings.defaultActionAfterTrack as ProjectSettings['defaultActionAfterTrack'];
  } else if (settings.defaultActionAfterTrack !== undefined) {
    warnings.push('Invalid defaultActionAfterTrack, using default');
  }

  if (settings.plannedEndTime === null || isNumber(settings.plannedEndTime)) {
    result.plannedEndTime = settings.plannedEndTime;
  } else if (settings.plannedEndTime !== undefined) {
    warnings.push('Invalid plannedEndTime, using default');
  }

  if (typeof settings.portableMode === 'boolean') {
    result.portableMode = settings.portableMode;
  } else if (settings.portableMode !== undefined) {
    warnings.push('Invalid portableMode value, using default');
  }

  return result;
};

const validateSessionState = (sessionState: unknown, warnings: string[]): ProjectSessionState => {
  const result = { ...DEFAULT_SESSION_STATE };

  if (!isObject(sessionState)) {
    return result;
  }

  if (sessionState.mode === 'preparation' || sessionState.mode === 'session') {
    result.mode = sessionState.mode;
  } else if (sessionState.mode !== undefined) {
    warnings.push('Invalid session mode, using default');
  }

  if (isArray(sessionState.playedTrackIds)) {
    result.playedTrackIds = sessionState.playedTrackIds.filter(isString);
  }

  if (isArray(sessionState.disabledTrackIds)) {
    result.disabledTrackIds = sessionState.disabledTrackIds.filter(isString);
  }

  if (isArray(sessionState.disabledGroupIds)) {
    result.disabledGroupIds = sessionState.disabledGroupIds.filter(isString);
  }

  if (sessionState.currentTrackId === null || isString(sessionState.currentTrackId)) {
    result.currentTrackId = sessionState.currentTrackId;
  }

  if (sessionState.sessionStartTime === null || isNumber(sessionState.sessionStartTime)) {
    result.sessionStartTime = sessionState.sessionStartTime;
  }

  return result;
};

const validateTrackSettings = (
  trackSettings: unknown,
  warnings: string[],
): Record<string, ProjectTrackSettings> => {
  const result: Record<string, ProjectTrackSettings> = {};

  if (!isObject(trackSettings)) {
    if (trackSettings !== undefined) {
      warnings.push('Invalid trackSettings, using empty');
    }
    return result;
  }

  for (const [key, value] of Object.entries(trackSettings)) {
    if (!isObject(value)) {
      warnings.push(`Invalid track settings for ${key}, skipping`);
      continue;
    }

    const settings: ProjectTrackSettings = {};

    if (value.pauseBetweenTracks === null || isNumber(value.pauseBetweenTracks)) {
      settings.pauseBetweenTracks = value.pauseBetweenTracks;
    }

    if (value.actionAfterTrack === null || isValidActionAfterTrack(value.actionAfterTrack)) {
      settings.actionAfterTrack =
        value.actionAfterTrack as ProjectTrackSettings['actionAfterTrack'];
    }

    result[key] = settings;
  }

  return result;
};

const validateGroupSettings = (
  groupSettings: unknown,
  warnings: string[],
): Record<string, ProjectGroupSettings> => {
  const result: Record<string, ProjectGroupSettings> = {};

  if (!isObject(groupSettings)) {
    if (groupSettings !== undefined) {
      warnings.push('Invalid groupSettings, using empty');
    }
    return result;
  }

  for (const [key, value] of Object.entries(groupSettings)) {
    if (!isObject(value)) {
      warnings.push(`Invalid group settings for ${key}, skipping`);
      continue;
    }

    const settings: ProjectGroupSettings = {};

    if (value.pauseBetweenTracks === null || isNumber(value.pauseBetweenTracks)) {
      settings.pauseBetweenTracks = value.pauseBetweenTracks;
    }

    if (value.actionAfterTrack === null || isValidActionAfterTrack(value.actionAfterTrack)) {
      settings.actionAfterTrack =
        value.actionAfterTrack as ProjectGroupSettings['actionAfterTrack'];
    }

    result[key] = settings;
  }

  return result;
};

export const validateProjectFile = (data: unknown): ValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isObject(data)) {
    return {
      isValid: false,
      errors: ['Project file is not a valid object'],
      warnings: [],
      data: null,
    };
  }

  if (data.version !== '2.0' && data.version !== '2.1') {
    if (data.version === undefined) {
      errors.push('Missing version field');
    } else {
      errors.push(`Unsupported version: ${JSON.stringify(data.version) ?? typeof data.version}`);
    }
  }

  let name = 'Untitled';
  if (isString(data.name)) {
    name = data.name;
  } else {
    warnings.push('Missing or invalid name, using "Untitled"');
  }

  const items: SavedProjectItem[] = [];
  if (!isArray(data.items)) {
    errors.push('Missing or invalid items array');
  } else {
    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i];
      if (validateSavedItem(item, errors, warnings)) {
        items.push(item);
      } else {
        warnings.push(`Skipping invalid item at index ${i}`);
      }
    }
  }

  let rootItems: string[] = [];
  if (!isArray(data.rootItems)) {
    errors.push('Missing or invalid rootItems array');
    rootItems = items.map((item) => item.id);
    warnings.push('Using all items as root items');
  } else {
    rootItems = data.rootItems.filter(isString);
    if (rootItems.length !== data.rootItems.length) {
      warnings.push('Some rootItems were invalid and filtered out');
    }
  }

  const settings = validateSettings(data.settings, warnings);

  const trackSettings = validateTrackSettings(data.trackSettings, warnings);

  const groupSettings = validateGroupSettings(data.groupSettings, warnings);

  const collections: SavedProjectCollection[] = [];
  const collectionIds = new Set<string>();
  if (data.collections !== undefined && !isArray(data.collections)) {
    errors.push('Invalid collections array');
  } else if (isArray(data.collections)) {
    data.collections.forEach((rawCollection, index) => {
      if (!isObject(rawCollection) || !isString(rawCollection.id) || !rawCollection.id.trim()) {
        errors.push(`Collection at index ${index} has invalid id`);
        return;
      }
      if (collectionIds.has(rawCollection.id)) {
        errors.push(`Duplicate collection id ${rawCollection.id}`);
        return;
      }
      if (
        !isString(rawCollection.name) ||
        !isArray(rawCollection.items) ||
        !isArray(rawCollection.rootItems)
      ) {
        errors.push(`Collection ${rawCollection.id} has invalid structure`);
        return;
      }
      const savedCollectionItems: SavedProjectItem[] = [];
      for (const item of rawCollection.items) {
        if (!validateSavedItem(item, errors, warnings)) return;
        savedCollectionItems.push(item);
      }
      if (!rawCollection.rootItems.every(isString)) {
        errors.push(`Collection ${rawCollection.id} has invalid rootItems`);
        return;
      }
      validateSavedItemGraph(
        savedCollectionItems,
        rawCollection.rootItems,
        rawCollection.id,
        errors,
      );
      collectionIds.add(rawCollection.id);
      collections.push({
        id: rawCollection.id,
        name: rawCollection.name,
        items: savedCollectionItems,
        rootItems: rawCollection.rootItems,
      });
    });
  }

  let collectionViewState: ProjectFile['collectionViewState'];
  if (data.collectionViewState !== undefined) {
    const rawBindings =
      isObject(data.collectionViewState) && isObject(data.collectionViewState.bindings)
        ? data.collectionViewState.bindings
        : null;
    if (!rawBindings) {
      warnings.push('Invalid collectionViewState, omitting');
    } else {
      const bindings: Record<string, string> = {};
      for (const [workspaceId, collectionId] of Object.entries(rawBindings)) {
        if (isString(workspaceId) && isString(collectionId) && collectionIds.has(collectionId)) {
          bindings[workspaceId] = collectionId;
        } else {
          warnings.push(`Invalid collection binding for ${workspaceId}, omitting`);
        }
      }
      collectionViewState = { bindings };
    }
  }

  const sessionState = validateSessionState(data.sessionState, warnings);

  const partyTrackDisplay =
    data.partyTrackDisplay !== undefined
      ? validatePartyTrackDisplay(data.partyTrackDisplay, warnings)
      : { ...DEFAULT_PARTY_TRACK_DISPLAY_SETTINGS };

  let partyThemeId: string | undefined;
  if (data.partyThemeId !== undefined) {
    if (isString(data.partyThemeId)) {
      partyThemeId = data.partyThemeId;
    } else {
      warnings.push('Invalid partyThemeId, omitting');
    }
  }

  const partyCustomizationSettings =
    data.partyCustomizationSettings !== undefined
      ? validatePartyCustomizationSettings(data.partyCustomizationSettings, warnings)
      : undefined;
  const groupDisplayDepth =
    typeof data.groupDisplayDepth === 'number' &&
    Number.isInteger(data.groupDisplayDepth) &&
    data.groupDisplayDepth >= 0 &&
    data.groupDisplayDepth <= 10
      ? data.groupDisplayDepth
      : undefined;

  let linkedParty: ProjectFile['linkedParty'];
  if (data.linkedParty !== undefined) {
    if (
      isObject(data.linkedParty) &&
      isString(data.linkedParty.id) &&
      isString(data.linkedParty.shortCode)
    ) {
      linkedParty = { id: data.linkedParty.id, shortCode: data.linkedParty.shortCode };
    } else {
      warnings.push('Invalid linkedParty, omitting');
    }
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
      warnings,
      data: null,
    };
  }

  const projectFile: ProjectFile = {
    version: data.version as ProjectFile['version'],
    name,
    items,
    rootItems,
    settings,
    trackSettings,
    groupSettings,
    sessionState,
    ...(linkedParty ? { linkedParty } : {}),
    partyTrackDisplay,
    ...(partyThemeId !== undefined ? { partyThemeId } : {}),
    ...(partyCustomizationSettings !== undefined ? { partyCustomizationSettings } : {}),
    ...(groupDisplayDepth !== undefined ? { groupDisplayDepth } : {}),
    ...(data.collections !== undefined || collections.length > 0 ? { collections } : {}),
    ...(collectionViewState !== undefined ? { collectionViewState } : {}),
  };

  return {
    isValid: true,
    errors: [],
    warnings,
    data: projectFile,
  };
};

export const validateProjectIntegrity = (projectFile: ProjectFile): string[] => {
  const warnings: string[] = [];
  const validateItems = (items: SavedProjectItem[], rootItems: string[], label: string): void => {
    const itemIds = new Set(items.map((item) => item.id));
    for (const rootId of rootItems) {
      if (!itemIds.has(rootId)) warnings.push(`${label} root item ${rootId} not found`);
    }
    for (const item of items) {
      if (item.type === 'group') {
        for (const childId of item.items) {
          if (!itemIds.has(childId))
            warnings.push(`${label} group ${item.id} references missing item ${childId}`);
        }
      }
    }
  };
  validateItems(projectFile.items, projectFile.rootItems, 'Project');
  projectFile.collections?.forEach((collection) =>
    validateItems(collection.items, collection.rootItems, `Collection ${collection.id}`),
  );

  return warnings;
};
