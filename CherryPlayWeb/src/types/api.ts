export interface AppConfigResponse {
  oauthEnabled: boolean;
  partyInfoPageEnabled: boolean;
  adminContactUrl?: string;
}

export type PartyLifecycleState = 'draft' | 'ready' | 'completed';

export type PartyDisplayStatusId =
  | 'draft'
  | 'scheduled'
  | 'starting_soon'
  | 'live'
  | 'organizer_offline'
  | 'party_ended';

export interface TransitionPartyLifecycleDto {
  partyLifecycleState: PartyLifecycleState;
}

export interface PartyPlaylistDto {
  items: PlayerItemDto[];
  totalDuration: number;
  totalTracks: number;
}

export interface PlayerItemDto {
  id: string;
  type: 'track' | 'group';
  name: string;
  duration?: number;
  items?: PlayerItemDto[];
  displayOrder: number;
  level: number;
}

export interface PublicPartyDto {
  id: string;
  name: string;
  title?: string;
  subtitle?: string;
  partyThemeId: string;
  groupDisplayDepth?: number;
  customizationSettings?: Record<string, unknown>;
  hasActiveSession: boolean;
  isListedInCatalog: boolean;
  sessionStartedAt?: string;
  description?: string;
  place?: string;
  city?: string;
  eventDateTime?: string;
  eventEndDateTime?: string;
  schedule?: string;
  timeZone?: string;
  partyLifecycleState: PartyLifecycleState;
  partyDisplayStatus: PartyDisplayStatusId;
}

export interface PartyStateDto {
  partyId: string;
  isSessionActive: boolean;
  partyDisplayStatus: PartyDisplayStatusId;
  sessionStartedAt?: string;
  playbackState?: PlaybackStateDto;
  playlist: PartyPlaylistDto;
  serverTrackIds?: string[];
}

export interface PlaybackStateDto {
  currentTrackId: string | null;
  status: 'idle' | 'playing' | 'paused' | 'ended';
  position: number;
  duration: number;
  volume: number;
  mode: 'preparation' | 'session';
  playedTrackIds: string[];
  disabledTrackIds: string[];
  disabledGroupIds: string[];
  sessionStartedAt?: string;
  lastUpdatedAt: string;
}

export interface PublicPartyListItemDto {
  id: string;
  name: string;
  shortCode: string;
  partyThemeId: string;
  hasActiveSession: boolean;
  createdAt: string;
  totalTracks: number;
  totalDuration: number;
  eventDateTime?: string;
  eventEndDateTime?: string;
  timeZone?: string;
  city?: string;
  shortDescription?: string;
  externalLinkUrl?: string;
  externalLinkText?: string;
  danceTags?: string[];
  organizerName?: string | null;
  partyLifecycleState: PartyLifecycleState;
}

export interface PartyDto {
  id: string;
  name: string;
  title?: string;
  subtitle?: string;
  shortCode: string;
  partyThemeId: string;
  groupDisplayDepth?: number;
  createdAt: string;
  hasActiveSession: boolean;
  partyLifecycleState: PartyLifecycleState;
  eventDateTime?: string;
  eventEndDateTime?: string;
  isListedInCatalog: boolean;
  description?: string;
  place?: string;
  city?: string;
  schedule?: string;
  timeZone?: string;
  shortDescription?: string;
  externalLinkUrl?: string;
  externalLinkText?: string;
  danceTags?: string[];
}

export interface CreatePartyDto {
  name: string;
  title?: string;
  subtitle?: string;
  partyThemeId: string;
  customizationSettings?: Record<string, unknown>;
  groupDisplayDepth?: number;
  eventDateTime?: string;
  eventEndDateTime?: string;
  isListedInCatalog?: boolean;
  description?: string;
  place?: string;
  city?: string;
  schedule?: string;
  timeZone?: string;
  shortDescription?: string;
  externalLinkUrl?: string;
  externalLinkText?: string;
  danceTags?: string[];
}

export interface UpdatePartyDto {
  name?: string;
  title?: string;
  subtitle?: string;
  partyThemeId?: string;
  customizationSettings?: Record<string, unknown>;
  groupDisplayDepth?: number;
  eventDateTime?: string;
  eventEndDateTime?: string;
  isListedInCatalog?: boolean;
  description?: string;
  place?: string;
  city?: string;
  schedule?: string;
  timeZone?: string;
  shortDescription?: string;
  externalLinkUrl?: string;
  externalLinkText?: string;
  danceTags?: string[];
}

export interface VisibleLockedThemeDto {
  themeId: string;
  packageCode: string;
  packageName: string;
}

export interface ThemeAccessDto {
  grantedThemeIds: string[];
  visibleLockedThemes: VisibleLockedThemeDto[];
  contactUrl: string;
}

export interface ApiErrorPayload {
  code?: string;
  message?: string;
  detail?: string;
  error?: string;
  limit?: number;
  themeId?: string;
  requiredPackageCodes?: string[];
  existingEntitlementId?: string;
  currentState?: PartyLifecycleState;
  requestedState?: PartyLifecycleState;
}

export interface AdminOrganizerListItemDto {
  id: string;
  name: string;
  email?: string;
  oauthProviders?: string[];
  oauthAccounts?: AdminOAuthAccountDto[];
  role: 'organizer' | 'admin';
  activeEntitlementsCount: number;
  createdAt: string;
}

export interface AdminOrganizerListResponse {
  items: AdminOrganizerListItemDto[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminPartyListItemDto {
  id: string;
  organizerId: string;
  organizerName: string;
  isOrganizerDeleted: boolean;
  name: string;
  title?: string | null;
  shortCode: string;
  city?: string | null;
  eventDateTime?: string | null;
  partyLifecycleState: PartyLifecycleState;
  isListedInCatalog: boolean;
  isDeleted: boolean;
  hasActiveSession: boolean;
  isOrganizerConnected: boolean;
}

export interface AdminPartyListResponse {
  items: AdminPartyListItemDto[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminPartyListQuery {
  organizerId?: string;
  query?: string;
  city?: string;
  partyLifecycleState?: PartyLifecycleState;
  isListedInCatalog?: boolean;
  isDeleted?: boolean;
  page?: number;
  pageSize?: number;
}

export interface AdminPartyDetailDto extends AdminPartyListItemDto {
  description?: string | null;
  subtitle?: string | null;
  place?: string | null;
  eventEndDateTime?: string | null;
  shortDescription?: string | null;
  timeZone?: string | null;
  schedule?: string | null;
  externalLinkUrl?: string | null;
  externalLinkText?: string | null;
  danceTags?: string[] | null;
  partyThemeId: string;
  playlist: PartyPlaylistDto;
  playbackState?: PlaybackStateDto | null;
}

export interface AdminPartyMutationDto {
  id: string;
  partyLifecycleState: PartyLifecycleState;
  isListedInCatalog: boolean;
}

export interface AdminPartySessionResetDto {
  id: string;
  wasReset: boolean;
  hasActiveSession: boolean;
  isOrganizerConnected: boolean;
  playbackState?: PlaybackStateDto | null;
}

export interface AdminOAuthAccountDto {
  provider: string;
  providerUserId?: string;
  providerUserName?: string;
}

export interface EntitlementDto {
  id: string;
  packageId: string;
  packageCode: string;
  packageName: string;
  kind: string;
  source: string;
  grantedAt: string;
  grantedByAdminId?: string | null;
  grantedByAdminName?: string | null;
  expiresAt?: string | null;
  usesRemaining?: number | null;
  revokedAt?: string | null;
  revokedByAdminId?: string | null;
  note?: string | null;
}

export interface AdminOrganizerDetailDto {
  id: string;
  name: string;
  email?: string;
  oauthAccounts?: AdminOAuthAccountDto[];
  role: 'organizer' | 'admin';
  createdAt: string;
  entitlements: EntitlementDto[];
}

export interface ThemePackageDto {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  isAutoGranted: boolean;
  isActive: boolean;
  themeIds: string[];
}

export interface ThemePackageListResponse {
  items: ThemePackageDto[];
}

export interface GrantEntitlementRequest {
  packageId: string;
  note?: string;
}

export interface CreateEntitlementRevocationRequest {
  readonly id: string;
  readonly entitlementId: string;
  readonly note?: string;
}

export interface EntitlementRevocationDto {
  id: string;
  entitlementId?: string | null;
  adminId: string;
  note?: string | null;
  createdAt: string;
}

export type { OrganizerDto } from '@cherryplay/components';
