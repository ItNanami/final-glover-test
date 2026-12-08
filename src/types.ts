export type EntityMode =
  | 'VESSEL // 1:1'
  | 'LIMINAL // OPW'
  | 'CONTAMINATED // 18+';

export type EntityVisibility = 'public' | 'dreamweaver';

export type AnomalyClass = 'Safe' | 'Euclid' | 'Seraphic';

export type RealityTheme = 'daylight' | 'risograph' | 'midnight';

export type BgmPreset = 'seraphic-chime' | 'dusk-organ' | 'rain-wire';

export type SvgArtVariant =
  | 'chrome-signage'
  | 'klein-wings'
  | 'riso-ophanim'
  | 'ocular-semaphore'
  | 'pole-labyrinth'
  | 'seraph-sigil';

export type ImageFitMode = 'cover' | 'contain';

export interface DisplayImageSettings {
  posX: number; // 0..100
  posY: number; // 0..100
  scale: number; // 100..250
  fit: ImageFitMode;
}

export interface Entity {
  id: string; // e.g., "#SRPH-042"
  name: string;
  jpSubtitle?: string;
  mode: EntityMode;
  visibility?: EntityVisibility;
  anomalyClass: AnomalyClass;
  syncRate: number;
  tagline: string;
  appearance: string;
  personality: string;
  lore: string;
  greeting: string;
  secretThought?: string;
  author: string;
  coordinates: string;
  tags: string[];
  avatarUrl?: string;
  avatarPosX?: number;
  avatarPosY?: number;
  avatarScale?: number;
  avatarFit?: ImageFitMode;
  videoUrl?: string;
  aiStudioUrl?: string;
  guideDocUrl?: string;
  svgArtVariant?: SvgArtVariant;
  isPublished?: boolean;
  ownerId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface EntityDraft {
  name: string;
  jpSubtitle?: string;
  mode: EntityMode;
  visibility?: EntityVisibility;
  anomalyClass: AnomalyClass;
  syncRate: number;
  tagline: string;
  appearance: string;
  personality: string;
  lore: string;
  greeting: string;
  secretThought?: string;
  author: string;
  coordinates?: string;
  tags: string[];
  avatarUrl?: string;
  avatarPosX?: number;
  avatarPosY?: number;
  avatarScale?: number;
  avatarFit?: ImageFitMode;
  videoUrl?: string;
  aiStudioUrl?: string;
  guideDocUrl?: string;
  svgArtVariant?: SvgArtVariant;
}

export interface SiteConfig {
  brandTitle: string;
  brandSubtitle: string;
  gateHeadline: string;
  gateSubtext: string;
  gateButtonLabel: string;
  heroHeadline: string;
  heroDescription: string;
  footerNote: string;
  defaultTheme: RealityTheme;
  bgmPreset: BgmPreset;
  bgmVolume: number;
  customTags: string[];
  guideDocUrl?: string;
  aiStudioUrl?: string;
  blueScreenSkyImageUrl?: string;
  blueScreenSkyPosX?: number;
  blueScreenSkyPosY?: number;
  blueScreenSkyScale?: number;
  gateDisplayImageUrl?: string;
  gateDisplayPosX?: number;
  gateDisplayPosY?: number;
  gateDisplayScale?: number;
  heroDisplayImageUrl?: string;
  heroDisplayPosX?: number;
  heroDisplayPosY?: number;
  heroDisplayScale?: number;
  pageBgImageUrl?: string;
  pageBgPosX?: number;
  pageBgPosY?: number;
  pageBgScale?: number;
  pageBgOpacity?: number;
  pageBgBlur?: number;
}

export type SiteDisplaySlot = 'sky' | 'gate' | 'hero' | 'bg';

export interface PasserbyProfile {
  uid: string;
  displayName: string;
  callsign: string;
  title?: string;
  bio?: string;
  avatarUrl?: string;
  favoriteFrequency?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PasserbyProfileDraft {
  displayName: string;
  callsign: string;
  title?: string;
  bio?: string;
  avatarUrl?: string;
  favoriteFrequency?: string;
}

export interface SavedEntityRecord {
  userId: string;
  entityDocId: string;
  entityDisplayId: string;
  entityName: string;
  createdAt: string;
}

export interface EntityComment {
  id: string;
  entityId: string;
  userId: string;
  authorName: string;
  authorCallsign?: string;
  authorTitle?: string;
  authorAvatarUrl?: string;
  isOwnerAuthor: boolean;
  content: string;
  createdAt: string;
  updatedAt?: string;
}

export type StabilizationStepKey = 'like' | 'save' | 'comment';

export interface StabilizationState {
  hasLiked: boolean;
  hasSaved: boolean;
  hasCommented: boolean;
  completedSteps: number;
  totalSteps: 1;
  percent: number;
  isStabilized: boolean;
  missingSteps: StabilizationStepKey[];
}

export type FrequencyStabilityTier = 'unstable' | 'weak' | 'tuning' | 'stable' | 'peak';

export interface EntityStabilitySummary {
  likeCount: number;
  hasLiked: boolean;
}

export interface FrequencyStabilityMetric {
  likeCount: number;
  hasLiked: boolean;
  targetLikes: number;
  percent: number;
  filledSegments: number;
  tier: FrequencyStabilityTier;
  tierLabel: string;
  isMaxed: boolean;
}

export type AgeVerificationStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface AgeVerificationRequest {
  userId: string;
  requesterName: string;
  requesterCallsign: string;
  declaredBirthYear?: number;
  note?: string;
  proofImageUrl?: string;
  status: Exclude<AgeVerificationStatus, 'none'>;
  ownerReply?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  submittedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgeVerificationSubmissionDraft {
  requesterName: string;
  requesterCallsign: string;
  declaredBirthYear?: number | string;
  note?: string;
  proofImageUrl: string;
}

export interface DreamweaverGrant {
  email: string;
  active: boolean;
  displayName?: string;
  note?: string;
  grantedBy: string;
  createdAt: string;
  updatedAt: string;
}

export type DreamweaverRequestStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface DreamweaverAccessRequest {
  userId: string;
  requesterEmail: string;
  requesterName: string;
  requesterCallsign: string;
  reason: string;
  status: Exclude<DreamweaverRequestStatus, 'none'>;
  ownerReply?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  submittedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface DreamweaverRequestSubmissionDraft {
  requesterEmail: string;
  requesterName: string;
  requesterCallsign: string;
  reason: string;
}

export interface FilterCriteria {
  modeTab: 'ALL' | EntityMode | 'SAVED' | 'DREAMWEAVER';
  anomalyFilter?: AnomalyClass | null;
  searchQuery: string;
  selectedTags: string[];
  savedDisplayIds?: string[];
}
