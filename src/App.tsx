/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookOpen,
  Compass,
  Inbox,
  Lock,
  Moon,
  Pencil,
  Radio,
  Settings,
  ShieldCheck,
  Tag,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AgeVerificationRequest,
  AgeVerificationStatus,
  AnomalyClass,
  BgmPreset,
  DreamweaverAccessRequest,
  DreamweaverGrant,
  DreamweaverRequestStatus,
  Entity,
  EntityDraft,
  EntityMode,
  EntityStabilitySummary,
  PasserbyProfile,
  RealityTheme,
  SavedEntityRecord,
  SiteConfig,
  SiteDisplaySlot,
} from './types';
import { SEED_ENTITIES } from './data/seedEntities';
import {
  canAccessContaminatedFrequency,
  canAccessDreamweaverEntities,
  DEFAULT_PRESET_TAGS,
  DEFAULT_SITE_CONFIG,
  deleteTagAcrossArchive,
  filterEntities,
  formatAgeVerificationStatusLabel,
  formatAnomalyLabel,
  generateEntityId,
  getDisplayImageStyle,
  isContaminatedEntity,
  isDreamweaverEntity,
  mergeCustomTags,
  normalizeTag,
  renameTagAcrossArchive,
  sanitizeDisplayImageUrl,
  TWILIGHT_BROADCAST_EVENTS,
} from './utils/archiveLogic';
import {
  deleteAgeVerificationInCloud,
  deleteDreamweaverRequestInCloud,
  deleteEntityFromCloud,
  fetchEntityLikeCount,
  fetchEntityStabilitySummaries,
  grantDreamweaverRoleInCloud,
  redactAgeVerificationProofInCloud,
  reviewAgeVerificationInCloud,
  reviewDreamweaverRequestInCloud,
  revokeDreamweaverRoleInCloud,
  saveEntityToCloud,
  savePasserbyProfileToCloud,
  saveSiteConfigToCloud,
  seedInitialArchiveToCloud,
  signInWithGoogleOwner,
  signInWithGooglePasserby,
  signOutOwner,
  submitAgeVerificationProof,
  submitDreamweaverAccessRequest,
  subscribeAuthState,
  subscribeContaminatedArchive,
  subscribeDreamweaverArchive,
  subscribeOwnerAgeVerifications,
  subscribeOwnerDreamweaverRequests,
  subscribeOwnerDreamweavers,
  subscribePasserbyProfile,
  subscribePublicArchive,
  subscribeSavedEntities,
  subscribeUserAgeVerification,
  subscribeUserDreamweaverRequest,
  subscribeUserDreamweaverStatus,
  syncEntityTagUpdatesToCloud,
  toggleDreamweaverActiveInCloud,
  toggleEntityLikeInCloud,
  toggleSaveEntityInCloud,
  withdrawAgeVerificationRequest,
  withdrawDreamweaverAccessRequest,
} from './services/firebase';
import { bgmController } from './utils/bgmEngine';
import { MainGateScreen } from './components/MainGateScreen';
import { WatchingSeraph } from './components/WatchingSeraph';
import { EntityCard, EmptyArchiveState } from './components/EntityCard';
import { RealityCheckModal } from './components/RealityCheckModal';
import { DreamweaverRequestModal } from './components/DreamweaverRequestModal';
import { AmbienceSynthWidget } from './components/AmbienceSynthWidget';
import { EntityDetailModal } from './components/EntityDetailModal';
import { RegisterEntityModal } from './components/RegisterEntityModal';
import { Dreamscape3DModal } from './components/Dreamscape3DModal';
import { GuideDocModal } from './components/GuideDocModal';
import { OwnerAdminModal } from './components/OwnerAdminModal';
import { TagManagerPanel } from './components/TagManagerPanel';
import { PageBackgroundLayer } from './components/PageBackgroundLayer';
import { PasserbyProfileModal } from './components/PasserbyProfileModal';

const STORAGE_THEME_KEY = 'denchuu_seraph_theme_v2';

const THEME_BUTTON_LABELS: Record<RealityTheme, { icon: string; label: string }> = {
  daylight: { icon: '☀', label: 'BẠCH NHẬT' },
  risograph: { icon: '◈', label: 'MỰC LAM' },
  midnight: { icon: '☾', label: 'MÀN HÌNH XANH' },
};

const THEME_CYCLE: RealityTheme[] = ['daylight', 'risograph', 'midnight'];

const ANOMALY_LEVELS: Array<{
  id: AnomalyClass;
  label: string;
  desc: string;
}> = [
  { id: 'Safe', label: 'Tĩnh Lặng', desc: 'Tần số dịu êm' },
  { id: 'Euclid', label: 'Biến Dị', desc: 'Tần số bạc lỏng' },
  { id: 'Seraphic', label: 'Chí Thiên', desc: 'Tần số lục dực' },
];

export default function App() {
  // 1. Opening Main Screen Gate (?autostart=1 bypasses straight to archive for testing)
  const [hasEnteredArchive, setHasEnteredArchive] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('autostart') === '1';
    } catch {
      return false;
    }
  });

  // 2. Auth & Live Cloud State (Read-Only for Visitors, Full Control for Verified Owner)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isOwner, setIsOwner] = useState<boolean>(false);
  const [isCloudSynced, setIsCloudSynced] = useState<boolean>(false);

  const [standardEntities, setStandardEntities] = useState<Entity[]>(SEED_ENTITIES);
  const [contaminatedEntities, setContaminatedEntities] = useState<Entity[]>([]);
  const [dreamweaverEntities, setDreamweaverEntities] = useState<Entity[]>([]);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);

  const userChoseThemeRef = useRef(false);
  const [theme, setTheme] = useState<RealityTheme>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === 'midnight' || saved === 'risograph' || saved === 'daylight') {
        return saved;
      }
    } catch {
      // Ignore storage error
    }
    return DEFAULT_SITE_CONFIG.defaultTheme;
  });

  const [selectedBgm, setSelectedBgm] = useState<BgmPreset>(DEFAULT_SITE_CONFIG.bgmPreset);

  // 3. Filtering State (Mode + 3-Level Noise Anomaly Filter + Search + Tags)
  const [modeTab, setModeTab] = useState<'ALL' | EntityMode | 'SAVED' | 'DREAMWEAVER'>('ALL');
  const [anomalyFilter, setAnomalyFilter] = useState<AnomalyClass | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [filterNewTagInput, setFilterNewTagInput] = useState('');
  const [isManagingTags, setIsManagingTags] = useState(false);

  // 4. Passerby Profile, Saved Entities, Stability Summaries, Age Verification & Dreamweaver Role State
  const [passerbyProfile, setPasserbyProfile] = useState<PasserbyProfile | null>(null);
  const [savedRecords, setSavedRecords] = useState<SavedEntityRecord[]>([]);
  const [isDreamweaver, setIsDreamweaver] = useState<boolean>(false);
  const [entityStabilityMap, setEntityStabilityMap] = useState<
    Record<string, EntityStabilitySummary>
  >({});
  const [likingEntityId, setLikingEntityId] = useState<string | null>(null);
  const [ageVerificationRecord, setAgeVerificationRecord] =
    useState<AgeVerificationRequest | null>(null);
  const [dreamweaverRequestRecord, setDreamweaverRequestRecord] =
    useState<DreamweaverAccessRequest | null>(null);
  const [ownerAgeVerifications, setOwnerAgeVerifications] = useState<AgeVerificationRequest[]>([]);
  const [ownerDreamweavers, setOwnerDreamweavers] = useState<DreamweaverGrant[]>([]);
  const [ownerDreamweaverRequests, setOwnerDreamweaverRequests] = useState<
    DreamweaverAccessRequest[]
  >([]);
  const [isPasserbyModalOpen, setIsPasserbyModalOpen] = useState(false);
  const [passerbyModalInitialTab, setPasserbyModalInitialTab] = useState<'profile' | 'saved'>('profile');

  // 5. Modals & Interactive States
  const [activeEntity, setActiveEntity] = useState<Entity | null>(null);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [editingEntity, setEditingEntity] = useState<Entity | null>(null);
  const [prefillDraft, setPrefillDraft] = useState<Partial<Entity> | null>(null);

  const [twilightBroadcastBanner, setTwilightBroadcastBanner] = useState<string | null>(null);

  const [isOwnerPortalOpen, setIsOwnerPortalOpen] = useState(false);
  const [ownerPortalInitialTab, setOwnerPortalInitialTab] = useState<SiteDisplaySlot | null>(null);
  const [ownerPortalInitialSection, setOwnerPortalInitialSection] = useState<
    'config' | 'inbox' | 'dreamweavers'
  >('config');
  const [isRealityCheckOpen, setIsRealityCheckOpen] = useState(false);
  const [isDreamweaverRequestOpen, setIsDreamweaverRequestOpen] = useState(false);

  const [isScanningRandom, setIsScanningRandom] = useState(false);
  const [scanningFreqDisplay, setScanningFreqDisplay] = useState('404.66 MHz');
  const [is3DOpen, setIs3DOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Subscribe to Firebase Auth & Public Firestore Archive
  useEffect(() => {
    const unsubAuth = subscribeAuthState(({ user, isOwner: verifiedOwner }) => {
      setAuthUser(user);
      setIsOwner(verifiedOwner);
    });

    const unsubArchive = subscribePublicArchive(
      (cloudEntities) => {
        if (cloudEntities && cloudEntities.length > 0) {
          setStandardEntities(cloudEntities);
          setIsCloudSynced(true);
        } else {
          setStandardEntities(SEED_ENTITIES);
          setIsCloudSynced(false);
        }
      },
      (cloudConfig) => {
        if (cloudConfig) {
          // If Firestore still has the previous legacy default strings, upgrade display seamlessly to the new lore defaults
          const isLegacySeed = cloudConfig.brandTitle === 'ĐIỆN TRỤ · CHÍ THIÊN';
          const merged: SiteConfig = {
            brandTitle:
              !isLegacySeed && cloudConfig.brandTitle
                ? cloudConfig.brandTitle
                : DEFAULT_SITE_CONFIG.brandTitle,
            brandSubtitle:
              !isLegacySeed && cloudConfig.brandSubtitle
                ? cloudConfig.brandSubtitle
                : DEFAULT_SITE_CONFIG.brandSubtitle,
            gateHeadline:
              !isLegacySeed && cloudConfig.gateHeadline
                ? cloudConfig.gateHeadline
                : DEFAULT_SITE_CONFIG.gateHeadline,
            gateSubtext:
              !isLegacySeed && cloudConfig.gateSubtext
                ? cloudConfig.gateSubtext
                : DEFAULT_SITE_CONFIG.gateSubtext,
            gateButtonLabel:
              !isLegacySeed && cloudConfig.gateButtonLabel
                ? cloudConfig.gateButtonLabel
                : DEFAULT_SITE_CONFIG.gateButtonLabel,
            heroHeadline:
              !isLegacySeed && cloudConfig.heroHeadline
                ? cloudConfig.heroHeadline
                : DEFAULT_SITE_CONFIG.heroHeadline,
            heroDescription:
              !isLegacySeed && cloudConfig.heroDescription
                ? cloudConfig.heroDescription
                : DEFAULT_SITE_CONFIG.heroDescription,
            footerNote:
              !isLegacySeed && cloudConfig.footerNote
                ? cloudConfig.footerNote
                : DEFAULT_SITE_CONFIG.footerNote,
            defaultTheme: cloudConfig.defaultTheme || DEFAULT_SITE_CONFIG.defaultTheme,
            bgmPreset: cloudConfig.bgmPreset || DEFAULT_SITE_CONFIG.bgmPreset,
            bgmVolume: cloudConfig.bgmVolume ?? DEFAULT_SITE_CONFIG.bgmVolume,
            customTags:
              cloudConfig.customTags && cloudConfig.customTags.length > 0
                ? mergeCustomTags([], cloudConfig.customTags)
                : DEFAULT_PRESET_TAGS,
            guideDocUrl: cloudConfig.guideDocUrl,
            aiStudioUrl: cloudConfig.aiStudioUrl,
            blueScreenSkyImageUrl: cloudConfig.blueScreenSkyImageUrl,
            blueScreenSkyPosX: cloudConfig.blueScreenSkyPosX,
            blueScreenSkyPosY: cloudConfig.blueScreenSkyPosY,
            blueScreenSkyScale: cloudConfig.blueScreenSkyScale,
            gateDisplayImageUrl: cloudConfig.gateDisplayImageUrl,
            gateDisplayPosX: cloudConfig.gateDisplayPosX,
            gateDisplayPosY: cloudConfig.gateDisplayPosY,
            gateDisplayScale: cloudConfig.gateDisplayScale,
            heroDisplayImageUrl: cloudConfig.heroDisplayImageUrl,
            heroDisplayPosX: cloudConfig.heroDisplayPosX,
            heroDisplayPosY: cloudConfig.heroDisplayPosY,
            heroDisplayScale: cloudConfig.heroDisplayScale,
            pageBgImageUrl: cloudConfig.pageBgImageUrl,
            pageBgPosX: cloudConfig.pageBgPosX,
            pageBgPosY: cloudConfig.pageBgPosY,
            pageBgScale: cloudConfig.pageBgScale,
            pageBgOpacity: cloudConfig.pageBgOpacity,
            pageBgBlur: cloudConfig.pageBgBlur,
          };
          setSiteConfig(merged);
          setSelectedBgm(merged.bgmPreset);
          if (!userChoseThemeRef.current) {
            setTheme(merged.defaultTheme);
          }
        }
      }
    );

    return () => {
      unsubAuth();
      unsubArchive();
    };
  }, []);

  // Subscribe to signed-in Passerby Profile, Saved Entities, Age Verification & Dreamweaver Role Status
  useEffect(() => {
    if (!authUser || !authUser.emailVerified) {
      setPasserbyProfile(null);
      setSavedRecords([]);
      setAgeVerificationRecord(null);
      setDreamweaverRequestRecord(null);
      setIsDreamweaver(false);
      setModeTab((prev) => (prev === 'SAVED' || prev === 'DREAMWEAVER' ? 'ALL' : prev));
      return;
    }

    const unsubProfile = subscribePasserbyProfile(authUser, setPasserbyProfile);
    const unsubSaved = subscribeSavedEntities(authUser.uid, setSavedRecords);
    const unsubAgeVerify = subscribeUserAgeVerification(authUser.uid, setAgeVerificationRecord);
    const unsubDreamweaver = subscribeUserDreamweaverStatus(authUser, setIsDreamweaver);
    const unsubDreamweaverReq = subscribeUserDreamweaverRequest(
      authUser.uid,
      setDreamweaverRequestRecord
    );

    return () => {
      unsubProfile();
      unsubSaved();
      unsubAgeVerify();
      unsubDreamweaver();
      unsubDreamweaverReq();
    };
  }, [authUser]);

  // Subscribe to Owner Age Verification Inbox, Dreamweaver Role Directory & Access Requests (strictly Owner-only)
  useEffect(() => {
    if (!isOwner) {
      setOwnerAgeVerifications([]);
      setOwnerDreamweavers([]);
      setOwnerDreamweaverRequests([]);
      return;
    }
    const unsubInbox = subscribeOwnerAgeVerifications(setOwnerAgeVerifications);
    const unsubDreamweavers = subscribeOwnerDreamweavers(setOwnerDreamweavers);
    const unsubDreamweaverRequests = subscribeOwnerDreamweaverRequests(
      setOwnerDreamweaverRequests
    );
    return () => {
      unsubInbox();
      unsubDreamweavers();
      unsubDreamweaverRequests();
    };
  }, [isOwner]);

  const verificationStatus: AgeVerificationStatus = ageVerificationRecord?.status ?? 'none';
  const dreamweaverRequestStatus: DreamweaverRequestStatus =
    dreamweaverRequestRecord?.status ?? 'none';
  const hasContaminatedAccess = canAccessContaminatedFrequency({
    isOwner,
    verificationStatus,
  });
  const hasDreamweaverAccess = canAccessDreamweaverEntities({
    isOwner,
    isDreamweaver,
  });

  // Subscribe to Isolated Contaminated Frequency Archive ONLY when verified 18+ or Owner
  useEffect(() => {
    if (!hasContaminatedAccess) {
      setContaminatedEntities([]);
      setActiveEntity((prev) =>
        prev && !isDreamweaverEntity(prev) && isContaminatedEntity(prev) ? null : prev
      );
      return;
    }
    return subscribeContaminatedArchive(true, setContaminatedEntities);
  }, [hasContaminatedAccess]);

  // Subscribe to Isolated Dreamweaver Archive ONLY when Owner or granted active Dreamweaver
  useEffect(() => {
    if (!hasDreamweaverAccess) {
      setDreamweaverEntities([]);
      setModeTab((prev) => (prev === 'DREAMWEAVER' ? 'ALL' : prev));
      setActiveEntity((prev) => (prev && isDreamweaverEntity(prev) ? null : prev));
      return;
    }
    return subscribeDreamweaverArchive(true, setDreamweaverEntities);
  }, [hasDreamweaverAccess]);

  const entities = useMemo(() => {
    const byId = new Map<string, Entity>();
    for (const ent of standardEntities) {
      byId.set(ent.id.toUpperCase(), ent);
    }
    if (hasContaminatedAccess) {
      for (const ent of contaminatedEntities) {
        byId.set(ent.id.toUpperCase(), ent);
      }
    }
    if (hasDreamweaverAccess) {
      for (const ent of dreamweaverEntities) {
        byId.set(ent.id.toUpperCase(), ent);
      }
    }
    const merged = Array.from(byId.values());
    merged.sort((a, b) => b.id.localeCompare(a.id));
    return merged;
  }, [
    standardEntities,
    contaminatedEntities,
    dreamweaverEntities,
    hasContaminatedAccess,
    hasDreamweaverAccess,
  ]);

  // Load live frequency stability (like counts + user liked state) for cloud-backed entities
  useEffect(() => {
    const cloudBacked: Entity[] = [
      ...(isCloudSynced ? standardEntities : []),
      ...(hasContaminatedAccess ? contaminatedEntities : []),
      ...(hasDreamweaverAccess ? dreamweaverEntities : []),
    ];

    if (cloudBacked.length === 0) {
      return;
    }

    let cancelled = false;
    const uid = authUser && authUser.emailVerified ? authUser.uid : null;

    void fetchEntityStabilitySummaries(cloudBacked, uid).then((summaries) => {
      if (!cancelled) {
        setEntityStabilityMap((prev) => ({ ...prev, ...summaries }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    standardEntities,
    contaminatedEntities,
    dreamweaverEntities,
    isCloudSynced,
    hasContaminatedAccess,
    hasDreamweaverAccess,
    authUser,
  ]);

  const handleEntityLikeSynced = (entityId: string, hasLiked: boolean, likeCount: number) => {
    const key = entityId.toUpperCase();
    setEntityStabilityMap((prev) => ({
      ...prev,
      [key]: { hasLiked, likeCount },
    }));
  };

  const handleQuickToggleEntityLike = async (entity: Entity) => {
    if (!authUser || !authUser.emailVerified) {
      try {
        await signInWithGooglePasserby();
      } catch {
        // User cancelled or popup blocked
      }
      return;
    }

    const key = entity.id.toUpperCase();
    const current = entityStabilityMap[key] ?? { likeCount: 0, hasLiked: false };
    const optimisticLiked = !current.hasLiked;
    const optimisticCount = Math.max(0, current.likeCount + (optimisticLiked ? 1 : -1));

    setLikingEntityId(entity.id);
    setEntityStabilityMap((prev) => ({
      ...prev,
      [key]: { hasLiked: optimisticLiked, likeCount: optimisticCount },
    }));

    try {
      const nextLiked = await toggleEntityLikeInCloud(
        entity.id,
        current.hasLiked,
        entity.mode,
        entity.visibility
      );
      const freshCount = await fetchEntityLikeCount(entity.id, entity.mode, entity.visibility);
      setEntityStabilityMap((prev) => ({
        ...prev,
        [key]: {
          hasLiked: nextLiked,
          likeCount: nextLiked ? Math.max(1, freshCount) : freshCount,
        },
      }));
    } catch {
      // Revert optimistic update on error
      setEntityStabilityMap((prev) => ({
        ...prev,
        [key]: current,
      }));
    } finally {
      setLikingEntityId((prev) => (prev === entity.id ? null : prev));
    }
  };

  const pendingInboxCount = useMemo(
    () => ownerAgeVerifications.filter((r) => r.status === 'pending').length,
    [ownerAgeVerifications]
  );

  const activeDreamweaverCount = useMemo(
    () => ownerDreamweavers.filter((g) => g.active).length,
    [ownerDreamweavers]
  );

  const pendingDreamweaverRequestCount = useMemo(
    () => ownerDreamweaverRequests.filter((r) => r.status === 'pending').length,
    [ownerDreamweaverRequests]
  );

  const humanityStatus = isOwner
    ? 'CHỦ QUÁN · TOÀN QUYỀN TẦN SỐ 18+'
    : formatAgeVerificationStatusLabel(verificationStatus);

  // Sync 3-Theme Mode to <html> for CSS custom properties and Tailwind dark variant
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    if (theme === 'midnight') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // Ignore storage error
    }
  }, [theme]);

  const resolvedHeroDisplayUrl = sanitizeDisplayImageUrl(siteConfig.heroDisplayImageUrl);
  const heroDisplayStyle = getDisplayImageStyle({
    posX: siteConfig.heroDisplayPosX,
    posY: siteConfig.heroDisplayPosY,
    scale: siteConfig.heroDisplayScale,
    fit: 'cover',
  });

  useEffect(() => {
    setHeroImgFailed(false);
  }, [resolvedHeroDisplayUrl]);

  const handleSelectTheme = (next: RealityTheme) => {
    userChoseThemeRef.current = true;
    setTheme(next);
  };

  const handleCycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(theme);
    handleSelectTheme(THEME_CYCLE[(idx + 1) % THEME_CYCLE.length]);
  };

  const handleEnterFromMainGate = async (playMusic: boolean) => {
    setHasEnteredArchive(true);
    if (playMusic) {
      await bgmController.start(selectedBgm, siteConfig.bgmVolume);
    }
  };

  const availableTags = useMemo(() => {
    const entityTags = entities.flatMap((e) => e.tags);
    return mergeCustomTags(siteConfig.customTags, entityTags);
  }, [siteConfig.customTags, entities]);

  const savedDisplayIds = useMemo(
    () => savedRecords.map((rec) => rec.entityDisplayId.toUpperCase()),
    [savedRecords]
  );

  const savedDisplayIdSet = useMemo(() => new Set(savedDisplayIds), [savedDisplayIds]);

  const filteredEntities = useMemo(
    () =>
      filterEntities(entities, {
        modeTab,
        anomalyFilter,
        searchQuery,
        selectedTags,
        savedDisplayIds,
      }),
    [entities, modeTab, anomalyFilter, searchQuery, selectedTags, savedDisplayIds]
  );

  const vesselCount = useMemo(
    () => entities.filter((e) => e.mode === 'VESSEL // 1:1').length,
    [entities]
  );
  const liminalCount = useMemo(
    () => entities.filter((e) => e.mode === 'LIMINAL // OPW').length,
    [entities]
  );
  const contaminatedCount = useMemo(
    () => (hasContaminatedAccess ? contaminatedEntities.length : 0),
    [hasContaminatedAccess, contaminatedEntities]
  );
  const dreamweaverCount = useMemo(
    () => (hasDreamweaverAccess ? dreamweaverEntities.length : 0),
    [hasDreamweaverAccess, dreamweaverEntities]
  );

  const toggleFilterTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.some((t) => t.toLowerCase() === tag.toLowerCase())
        ? prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
        : [...prev, tag]
    );
  };

  // Owner-only tag addition, rename, and deletion persisted to Cloud SiteConfig & affected Entities
  const handleAddTag = async (rawTag: string) => {
    if (!isOwner) return;
    const norm = normalizeTag(rawTag);
    if (!norm) {
      throw new Error('Vui lòng nhập tên nhãn hợp lệ.');
    }
    const updatedTags = mergeCustomTags(availableTags, [norm]);
    const nextConfig: SiteConfig = { ...siteConfig, customTags: updatedTags };
    setSiteConfig(nextConfig);
    await saveSiteConfigToCloud(nextConfig);
  };

  const handleCreateFilterTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const norm = normalizeTag(filterNewTagInput);
    if (!norm) return;
    setFilterNewTagInput('');
    if (!selectedTags.some((t) => t.toLowerCase() === norm.toLowerCase())) {
      setSelectedTags((prev) => [...prev, norm]);
    }
    await handleAddTag(norm);
  };

  const handleRenameTag = async (oldTag: string, newRawTag: string) => {
    if (!isOwner) return;
    const res = renameTagAcrossArchive(availableTags, entities, oldTag, newRawTag);
    if (!res.ok || !res.normalizedNewTag) {
      throw new Error(res.error || 'Không thể đổi tên nhãn.');
    }

    const nextConfig: SiteConfig = { ...siteConfig, customTags: res.nextTags };
    setSiteConfig(nextConfig);
    setStandardEntities(
      res.nextEntities.filter((e) => !isDreamweaverEntity(e) && !isContaminatedEntity(e))
    );
    setContaminatedEntities(
      res.nextEntities.filter((e) => !isDreamweaverEntity(e) && isContaminatedEntity(e))
    );
    setDreamweaverEntities(res.nextEntities.filter((e) => isDreamweaverEntity(e)));

    const oldKey = normalizeTag(oldTag).toLowerCase();
    setSelectedTags((prev) =>
      mergeCustomTags(
        [],
        prev.map((t) => (normalizeTag(t).toLowerCase() === oldKey ? res.normalizedNewTag! : t))
      )
    );

    if (activeEntity) {
      const updatedActive = res.nextEntities.find((e) => e.id === activeEntity.id);
      if (updatedActive) setActiveEntity(updatedActive);
    }

    if (!isCloudSynced) {
      await seedInitialArchiveToCloud(
        res.nextEntities.filter((e) => !isDreamweaverEntity(e) && !isContaminatedEntity(e)),
        nextConfig
      );
    } else {
      await saveSiteConfigToCloud(nextConfig);
      await syncEntityTagUpdatesToCloud(res.affectedEntities);
    }
  };

  const handleDeleteTag = async (targetTag: string) => {
    if (!isOwner) return;
    const res = deleteTagAcrossArchive(availableTags, entities, targetTag);
    if (!res.ok) {
      throw new Error(res.error || 'Không thể xóa nhãn.');
    }

    const nextConfig: SiteConfig = { ...siteConfig, customTags: res.nextTags };
    setSiteConfig(nextConfig);
    setStandardEntities(
      res.nextEntities.filter((e) => !isDreamweaverEntity(e) && !isContaminatedEntity(e))
    );
    setContaminatedEntities(
      res.nextEntities.filter((e) => !isDreamweaverEntity(e) && isContaminatedEntity(e))
    );
    setDreamweaverEntities(res.nextEntities.filter((e) => isDreamweaverEntity(e)));

    const targetKey = normalizeTag(targetTag).toLowerCase();
    setSelectedTags((prev) =>
      prev.filter((t) => normalizeTag(t).toLowerCase() !== targetKey)
    );

    if (activeEntity) {
      const updatedActive = res.nextEntities.find((e) => e.id === activeEntity.id);
      if (updatedActive) setActiveEntity(updatedActive);
    }

    if (!isCloudSynced) {
      await seedInitialArchiveToCloud(
        res.nextEntities.filter((e) => !isDreamweaverEntity(e) && !isContaminatedEntity(e)),
        nextConfig
      );
    } else {
      await saveSiteConfigToCloud(nextConfig);
      await syncEntityTagUpdatesToCloud(res.affectedEntities);
    }
  };

  // Owner-only Create or Update Entity persisted to Firestore
  const handleSaveEntity = async (
    draft: EntityDraft,
    newlyCreatedTags: string[],
    editingEntityId?: string
  ) => {
    if (!isOwner) return;

    if (!isCloudSynced) {
      await seedInitialArchiveToCloud(SEED_ENTITIES, siteConfig);
    }

    const displayId = editingEntityId || generateEntityId(entities);
    const lat = (34.5 + ((entities.length * 0.37) % 2.4)).toFixed(4);
    const lng = (138.8 + ((entities.length * 0.29) % 1.5)).toFixed(4);
    const coords = draft.coordinates || `${lat}° B · ${lng}° Đ`;

    await saveEntityToCloud(
      displayId,
      draft,
      coords,
      Boolean(editingEntityId),
      editingEntity?.mode,
      editingEntity?.visibility
    );

    if (newlyCreatedTags.length > 0) {
      const nextTags = mergeCustomTags(siteConfig.customTags, [
        ...draft.tags,
        ...newlyCreatedTags,
      ]);
      const nextCfg = { ...siteConfig, customTags: nextTags };
      setSiteConfig(nextCfg);
      await saveSiteConfigToCloud(nextCfg);
    }

    if (editingEntityId && activeEntity?.id === editingEntityId) {
      setActiveEntity((prev) =>
        prev
          ? {
              ...prev,
              ...draft,
              coordinates: coords,
            }
          : null
      );
    }

    setEditingEntity(null);
    setModeTab(
      draft.visibility === 'dreamweaver'
        ? 'DREAMWEAVER'
        : draft.mode === 'CONTAMINATED // 18+'
          ? 'CONTAMINATED // 18+'
          : 'ALL'
    );
    setAnomalyFilter(null);
    setSearchQuery('');
    setSelectedTags([]);
  };

  const handleDeleteEntity = async (target: Entity) => {
    if (!isOwner) return;
    if (!isCloudSynced) {
      await seedInitialArchiveToCloud(SEED_ENTITIES, siteConfig);
    }
    await deleteEntityFromCloud(target.id, target.mode, target.visibility);
    if (activeEntity?.id === target.id) {
      setActiveEntity(null);
    }
  };

  const handleRandomFrequency = () => {
    if (entities.length === 0 || isScanningRandom) return;
    setIsScanningRandom(true);
    let ticks = 0;
    const interval = window.setInterval(() => {
      ticks += 1;
      setScanningFreqDisplay(`${(100 + Math.random() * 899).toFixed(2)} MHz`);
      if (ticks >= 7) {
        window.clearInterval(interval);
        const randomIdx = Math.floor(Math.random() * entities.length);
        setIsScanningRandom(false);
        setActiveEntity(entities[randomIdx]);
      }
    }, 60);
  };

  const handleTriggerTwilightBroadcast = () => {
    const msg =
      TWILIGHT_BROADCAST_EVENTS[
        Math.floor(Math.random() * TWILIGHT_BROADCAST_EVENTS.length)
      ];
    setTwilightBroadcastBanner(msg);
  };

  const resetAllFilters = () => {
    setModeTab('ALL');
    setAnomalyFilter(null);
    setSearchQuery('');
    setSelectedTags([]);
  };

  const activeFilterCount =
    selectedTags.length +
    (searchQuery ? 1 : 0) +
    (modeTab !== 'ALL' ? 1 : 0) +
    (anomalyFilter ? 1 : 0);

  const anyModalOpen = Boolean(
    activeEntity ||
      isRegisterOpen ||
      isRealityCheckOpen ||
      isDreamweaverRequestOpen ||
      is3DOpen ||
      isGuideOpen ||
      isOwnerPortalOpen ||
      isPasserbyModalOpen
  );

  const sectorStatusLabel =
    modeTab === 'ALL'
      ? 'PHÂN KHU: TẤT CẢ TẦN SỐ'
      : modeTab === 'DREAMWEAVER'
        ? 'PHÂN KHU: KẺ DỆT MỘNG (DREAMWEAVER // 夢織専用)'
        : modeTab === 'SAVED'
          ? 'PHÂN KHU: TỦ HỒ SƠ ĐÃ LƯU CỦA NGƯỜI SANG ĐƯỜNG'
          : modeTab === 'CONTAMINATED // 18+'
            ? 'PHÂN KHU: TẦN SỐ Ô NHIỄM (CONTAMINATED // 汚染波長 · 18+)'
            : modeTab === 'VESSEL // 1:1'
              ? 'PHÂN KHU: TẦN SỐ ĐƠN (SOLO ECHO // 単一波長)'
              : 'PHÂN KHU: VÙNG NHIỄU SÓNG (GLITCH REALM // 異常領域)';

  const currentThemeInfo = THEME_BUTTON_LABELS[theme];

  return (
    <>
      {!hasEnteredArchive ? (
        <MainGateScreen
          siteConfig={siteConfig}
          entityCount={entities.length}
          theme={theme}
          onChangeTheme={handleSelectTheme}
          selectedBgm={selectedBgm}
          onSelectBgm={(preset) => {
            setSelectedBgm(preset);
            if (bgmController.isPlaying()) {
              void bgmController.setPreset(preset);
            }
          }}
          onEnterArchive={handleEnterFromMainGate}
          onOpen3DRealm={() => setIs3DOpen(true)}
          isOwner={isOwner}
          passerbyProfile={passerbyProfile}
          onOpenPasserbyProfile={() => {
            setPasserbyModalInitialTab('profile');
            setIsPasserbyModalOpen(true);
          }}
          onOpenOwnerPortal={(displayTab) => {
            setOwnerPortalInitialTab(displayTab ?? null);
            setIsOwnerPortalOpen(true);
          }}
        />
      ) : (
        <div
          className="min-h-screen flex flex-col denchuu-grid-bg text-[var(--text-main)] relative"
          data-state="archive-active"
        >
          <PageBackgroundLayer siteConfig={siteConfig} />

          {/* Midnight CRT Scanlines Overlay */}
          {theme === 'midnight' && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-50 crt-scanlines"
            />
          )}

          {/* Background Y2K Concentric Circles matching attached prototype */}
          <div className="bg-decor" aria-hidden="true">
            <svg
              className="absolute -left-[90px] top-[60px] w-[340px] h-[340px] text-[var(--cobalt)]"
              viewBox="0 0 300 300"
              fill="none"
            >
              <circle cx="150" cy="150" r="130" stroke="currentColor" strokeWidth="10" />
              <circle cx="150" cy="150" r="90" stroke="currentColor" strokeWidth="2" strokeDasharray="8 6" />
              <circle cx="150" cy="150" r="42" fill="currentColor" />
            </svg>
            <svg
              className="absolute -right-[70px] bottom-[40px] w-[300px] h-[300px] text-[var(--cobalt)]"
              viewBox="0 0 260 260"
              fill="none"
            >
              <circle cx="130" cy="130" r="110" stroke="currentColor" strokeWidth="3" />
              <circle cx="130" cy="130" r="65" stroke="currentColor" strokeWidth="12" />
              <path
                d="M130 5 L140 120 L255 130 L140 140 L130 255 L120 140 L5 130 L120 120 Z"
                fill="#E11D48"
                opacity="0.5"
              />
            </svg>
          </div>

          {/* Top Liquid Chrome Strip & Cobalt Lore Marquee */}
          <div className="relative z-20">
            <div className="chrome-bar" />
            <div className="ticker-wrap">
              <div className="ticker-track">
                <span>✦ TẦN SỐ ĐÈN ĐƯỜNG THỨ 7 · DENCHUU PROTOCOL // SERAPH-06</span>
                <span>[!] 04:44 SÁNG — KHÔNG NHÌN TRỰC DIỆN VÀO THỰC THỂ 6 CÁNH TRÊN CỘT ĐIỆN SỐ 00</span>
                <span>TẦN SỐ ĐƠN (SOLO ECHO // 単一波長) • VÙNG NHIỄU SÓNG (GLITCH REALM // 異常領域)</span>
                <span className="text-[#FF85A1]">✦ TÍN HIỆU ĐỒNG BỘ: 99.4% — 通行、標識につき。</span>
                <span>✦ TẦN SỐ ĐÈN ĐƯỜNG THỨ 7 · DENCHUU PROTOCOL // SERAPH-06</span>
                <span>[!] 04:44 SÁNG — KHÔNG NHÌN TRỰC DIỆN VÀO THỰC THỂ 6 CÁNH TRÊN CỘT ĐIỆN SỐ 00</span>
                <span>TẦN SỐ ĐƠN (SOLO ECHO // 単一波長) • VÙNG NHIỄU SÓNG (GLITCH REALM // 異常領域)</span>
                <span className="text-[#FF85A1]">✦ TÍN HIỆU ĐỒNG BỘ: 99.4% — 通行、標識につき。</span>
              </div>
            </div>
          </div>

          {/* Random Frequency Tuning Overlay matching attached prototype */}
          {isScanningRandom && (
            <div className="fixed inset-0 z-[80] flex items-center justify-center p-5 bg-[#002BFF]/92">
              <div className="tuning-box-glitch bg-[#040712] text-white border-2 border-white p-7 max-w-[400px] w-full text-center shadow-[8px_8px_0px_#E11D48]">
                <div className="font-tech text-[11px] text-[#38BDF8] mb-2">
                  /// ĐANG DÒ TẦN SỐ CỘT ĐIỆN SỐ 00 ///
                </div>
                <div className="font-pixel text-4xl font-bold tracking-wider mb-3 tabular-nums">
                  {scanningFreqDisplay}
                </div>
                <div className="h-2.5 bg-[#0F172A] border border-white">
                  <div className="h-full w-[72%] bg-[#E11D48]" />
                </div>
                <p className="font-pixel text-xs mt-2.5 text-[#BFDBFE]">
                  ĐANG KHÓA TÍN HIỆU SERAPH-06...
                </p>
              </div>
            </div>
          )}

          {/* Sticky Brutalist Header matching attached prototype */}
          <header className="sticky top-0 z-30 bg-[var(--bg-surface)] border-b-2 border-[var(--border)]">
            <div className="max-w-[1220px] w-full mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              {/* Brand Group: 48x48 Watching Seraph Eye + Glitch Title */}
              <div className="flex items-center gap-3 min-w-0">
                <WatchingSeraph compact />
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="font-pixel text-xl sm:text-2xl font-bold leading-none hover-glitch flex items-center gap-1.5 text-left"
                  >
                    <span className="text-[var(--cobalt)]">DENCHUU</span>
                    <span className="text-[var(--crimson)]">//</span>
                    <span>SERAPH-06</span>
                  </button>
                  <div className="font-tech text-[10px] text-[var(--text-muted)] mt-1 flex flex-wrap items-center gap-2">
                    <span className="truncate">{siteConfig.brandTitle} · 通行、標識につき。</span>
                    <span className="bg-[var(--crimson)] text-white px-1.5 py-0.5 text-[9px] font-bold">
                      04:44
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Action Buttons matching prototype (.header-actions) */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCycleTheme}
                  className="px-3 py-1.5 border-2 border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--cobalt)] hover:text-white font-pixel text-xs font-bold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>{currentThemeInfo.icon}</span>
                  <span>{currentThemeInfo.label}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIs3DOpen(true)}
                  className="px-3 py-1.5 border-2 border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--cobalt)] hover:text-white font-pixel text-xs font-bold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>CÕI TRỤ 3D</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsGuideOpen(true)}
                  title="Đọc hướng dẫn Google Docs do Chủ Quán viết"
                  className="px-3 py-1.5 border-2 border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--cobalt)] hover:text-white font-pixel text-xs font-bold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[var(--cobalt)]" />
                  <span>HƯỚNG DẪN</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsRealityCheckOpen(true)}
                  data-testid="humanity-verify-btn"
                  title={
                    hasContaminatedAccess
                      ? 'Đã xác minh độ tuổi 18+ · Mở khóa Tần Số Ô Nhiễm'
                      : verificationStatus === 'pending'
                        ? 'Minh chứng đang chờ Chủ Quán xét duyệt'
                        : 'Xác minh độ tuổi 18+ để mở khóa Tần Số Ô Nhiễm'
                  }
                  className={`px-3 py-1.5 border-2 font-pixel text-xs font-bold transition-colors whitespace-nowrap ${
                    hasContaminatedAccess
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white'
                      : verificationStatus === 'pending'
                        ? 'border-[#002BFF] bg-blue-50 dark:bg-blue-950/50 text-[#002BFF] dark:text-[#93C5FD] hover:bg-[#002BFF] hover:text-white'
                        : verificationStatus === 'rejected'
                          ? 'border-[#E11D48] bg-rose-50 dark:bg-rose-950/50 text-[#E11D48] hover:bg-[#E11D48] hover:text-white'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--cobalt)] hover:text-white'
                  }`}
                >
                  {hasContaminatedAccess
                    ? '[✓] NHÂN TÍNH'
                    : verificationStatus === 'pending'
                      ? '[⏳] NHÂN TÍNH'
                      : verificationStatus === 'rejected'
                        ? '[!] NHÂN TÍNH'
                        : '[?] NHÂN TÍNH'}
                </button>

                <button
                  type="button"
                  onClick={handleRandomFrequency}
                  title="Dò tần số ngẫu nhiên 1 thực thể"
                  className="px-3 py-1.5 bg-[#002BFF] text-white border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] hover:bg-[#1D4ED8] hover:-translate-x-px hover:-translate-y-px font-pixel text-xs font-bold transition-all inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>↰</span>
                  <span>DÒ TẦN SỐ</span>
                </button>

                {/* Passerby Profile Button */}
                <button
                  type="button"
                  onClick={() => {
                    setPasserbyModalInitialTab('profile');
                    setIsPasserbyModalOpen(true);
                  }}
                  title="Hồ Sơ Người Sang Đường & Tủ Nhân Vật Đã Lưu"
                  className="px-3 py-1.5 border-2 border-[var(--cobalt)] bg-[var(--bg-surface)] text-[var(--cobalt)] hover:bg-[var(--cobalt)] hover:text-white font-pixel text-xs font-bold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap max-w-[190px]"
                >
                  {passerbyProfile?.avatarUrl ? (
                    <img
                      src={passerbyProfile.avatarUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 object-cover border border-current shrink-0"
                    />
                  ) : (
                    <UserIcon className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">
                    {passerbyProfile ? passerbyProfile.displayName : 'NGƯỜI SANG ĐƯỜNG'}
                  </span>
                </button>

                {/* Owner-only Forge Signage, Verification Inbox & Admin vs Visitor Owner Gate */}
                {isOwner ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setOwnerPortalInitialTab(null);
                        setOwnerPortalInitialSection('dreamweavers');
                        setIsOwnerPortalOpen(true);
                      }}
                      title="Duyệt yêu cầu & cấp quyền Kẻ Dệt Mộng cho tài khoản Google"
                      className="px-2.5 py-1.5 border-2 border-[#070B19] bg-[#5B21B6] text-[#F5F3FF] hover:bg-[#4C1D95] font-pixel text-xs font-bold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Moon className="w-3.5 h-3.5" />
                      <span>DỆT MỘNG</span>
                      {pendingDreamweaverRequestCount > 0 ? (
                        <span className="px-1.5 py-0.5 bg-[#E11D48] text-white font-tech text-[10px] font-bold">
                          +{pendingDreamweaverRequestCount} chờ
                        </span>
                      ) : activeDreamweaverCount > 0 ? (
                        <span className="px-1.5 py-0.5 bg-[#070B19] text-[#DDD6FE] font-tech text-[10px] font-bold">
                          {activeDreamweaverCount}
                        </span>
                      ) : null}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOwnerPortalInitialTab(null);
                        setOwnerPortalInitialSection('inbox');
                        setIsOwnerPortalOpen(true);
                      }}
                      title="Hòm Thư Chủ Quán · Duyệt minh chứng độ tuổi 18+"
                      className="px-2.5 py-1.5 border-2 border-[#070B19] bg-[#18040E] text-[#FFE4E6] hover:bg-[#E11D48] hover:text-white font-pixel text-xs font-bold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Inbox className="w-3.5 h-3.5" />
                      <span>HÒM THƯ</span>
                      {pendingInboxCount > 0 && (
                        <span className="px-1.5 py-0.5 bg-[#E11D48] text-white font-tech text-[10px] font-bold">
                          {pendingInboxCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEntity(null);
                        setPrefillDraft(null);
                        setIsRegisterOpen(true);
                      }}
                      title="Khắc Biển Báo / Phát Sóng Mới (FORGE SIGNAGE // 標識作成)"
                      className="px-3 py-1.5 bg-[#E11D48] text-white border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] hover:bg-[#BE123C] hover:-translate-x-px hover:-translate-y-px font-pixel text-xs font-bold transition-all whitespace-nowrap"
                    >
                      + KHẮC BIỂN BÁO
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOwnerPortalInitialTab(null);
                        setOwnerPortalInitialSection('config');
                        setIsOwnerPortalOpen(true);
                      }}
                      aria-label="Mở Bảng Quản Trị Chủ Quán"
                      className="p-1.5 border-2 border-[var(--border)] bg-[var(--bg-sub)] text-[var(--cobalt)] hover:bg-[var(--cobalt)] hover:text-white transition-colors"
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      data-testid="dreamweaver-request-btn"
                      onClick={() => setIsDreamweaverRequestOpen(true)}
                      title="Gửi yêu cầu xin cấp quyền Kẻ Dệt Mộng (Dreamweaver Access)"
                      className={`px-2.5 py-1.5 border-2 font-pixel text-xs font-bold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                        isDreamweaver
                          ? 'border-[#070B19] bg-[#5B21B6] text-[#F5F3FF] hover:bg-[#4C1D95]'
                          : dreamweaverRequestStatus === 'pending'
                            ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-600 hover:text-white'
                            : 'border-[#6D28D9] bg-[var(--bg-surface)] text-[#5B21B6] dark:text-[#DDD6FE] hover:bg-[#5B21B6] hover:text-white'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isDreamweaver
                          ? 'KẺ DỆT MỘNG'
                          : dreamweaverRequestStatus === 'pending'
                            ? '[⏳] DỆT MỘNG'
                            : dreamweaverRequestStatus === 'rejected'
                              ? '[!] DỆT MỘNG'
                              : 'XIN DỆT MỘNG'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOwnerPortalInitialTab(null);
                        setOwnerPortalInitialSection('config');
                        setIsOwnerPortalOpen(true);
                      }}
                      className="px-3 py-1.5 border-2 border-[var(--border)] bg-[var(--bg-sub)] text-[var(--text-main)] hover:bg-[var(--cobalt)] hover:text-white font-pixel text-xs font-bold transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Lock className="w-3 h-3" />
                      <span>CHỦ QUÁN</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </header>

          {/* Main Archive Content matching attached prototype */}
          <main
            id="archive-top"
            className="flex-1 max-w-[1220px] w-full mx-auto px-4 pt-5 pb-16 relative z-10"
          >
            {/* Hero Retro Window (.retro-box + .hero-grid 1.7fr / 1fr) */}
            <section className="retro-box overflow-hidden">
              <div className="retro-titlebar">
                <span className="truncate">
                  C:\COT_DIEN_00\TAN_SO_07\ARCHIVE_INDEX.SYS
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setHasEnteredArchive(false)}
                    className="underline hover:text-[#FFE4E6] text-[10px] font-bold"
                  >
                    [CỔNG VÀO 04:44]
                  </button>
                  <span className="font-bold tabular-nums">
                    TÍN HIỆU: {String(entities.length).padStart(2, '0')}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[1.7fr_1fr]">
                {/* Left Column (.hero-left) */}
                <div className="p-6 pl-8 relative flex flex-col justify-between gap-4">
                  <div
                    aria-hidden="true"
                    className="crimson-dashed absolute left-3 top-2.5 bottom-2.5"
                  />

                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2.5">
                      <span className="bg-[#002BFF] text-white font-tech text-[10px] font-bold px-2 py-0.5 tracking-wider">
                        PHÂN KHU: CỘT ĐIỆN SỐ 00 · 04:44
                      </span>
                      <span className="border border-[var(--crimson)] text-[var(--crimson)] font-tech text-[10px] font-bold px-2 py-0.5">
                        ✦ PHÁT HIỆN TẦN SỐ SERAPH-06
                      </span>
                      <span className="font-tech text-[10px] text-[var(--text-muted)]">
                        {humanityStatus}
                      </span>
                      {isDreamweaver && !isOwner && (
                        <span className="bg-[#5B21B6] text-[#F5F3FF] font-tech text-[10px] font-bold px-2 py-0.5">
                          ☾ KẺ DỆT MỘNG
                        </span>
                      )}
                    </div>

                    <h1 className="text-2xl sm:text-[28px] font-black leading-[1.25] text-[var(--text-main)] mb-2.5">
                      Dưới cột điện số 00 lúc 04:44,{' '}
                      <span className="text-[var(--cobalt)] underline decoration-[var(--crimson)] underline-offset-4">
                        sáu đôi cánh
                      </span>{' '}
                      đang phát sóng.
                    </h1>

                    <p className="text-[13.5px] text-[var(--text-muted)] leading-relaxed max-w-[640px]">
                      {siteConfig.heroDescription}
                    </p>
                  </div>

                  {/* Mode Category Tabs matching prototype (.mode-tabs) */}
                  <div
                    role="tablist"
                    aria-label="Phân loại tần số"
                    className="flex flex-wrap gap-2.5 pt-3.5 border-t border-dashed border-[var(--border)]"
                  >
                    <button
                      role="tab"
                      type="button"
                      aria-selected={modeTab === 'ALL'}
                      onClick={() => setModeTab('ALL')}
                      className={`px-3.5 py-2 font-pixel text-xs sm:text-[13px] font-bold border-2 inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                        modeTab === 'ALL'
                          ? 'bg-[#002BFF] text-white border-[#070B19] shadow-[3px_3px_0px_#070B19]'
                          : 'bg-[var(--bg-surface)] text-[var(--text-main)] border-[var(--border)] hover:border-[var(--crimson)]'
                      }`}
                    >
                      <span>◈ TẤT CẢ TẦN SỐ ({entities.length})</span>
                    </button>

                    <button
                      role="tab"
                      type="button"
                      aria-selected={modeTab === 'VESSEL // 1:1'}
                      onClick={() => setModeTab('VESSEL // 1:1')}
                      className={`px-3.5 py-2 font-pixel text-xs sm:text-[13px] font-bold border-2 inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                        modeTab === 'VESSEL // 1:1'
                          ? 'bg-[#002BFF] text-white border-[#070B19] shadow-[3px_3px_0px_#070B19]'
                          : 'bg-[var(--bg-surface)] text-[var(--text-main)] border-[var(--border)] hover:border-[var(--crimson)]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="w-[18px] h-[18px] rounded-full bg-[#002BFF] text-white border border-white text-[11px] inline-flex items-center justify-center shrink-0"
                      >
                        →
                      </span>
                      <span>TẦN SỐ ĐƠN ({vesselCount})</span>
                      <small className="opacity-80 font-tech text-[10px] hidden sm:inline">
                        SOLO ECHO // 単一波長
                      </small>
                    </button>

                    <button
                      role="tab"
                      type="button"
                      aria-selected={modeTab === 'LIMINAL // OPW'}
                      onClick={() => setModeTab('LIMINAL // OPW')}
                      className={`px-3.5 py-2 font-pixel text-xs sm:text-[13px] font-bold border-2 inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                        modeTab === 'LIMINAL // OPW'
                          ? 'bg-[#E11D48] text-white border-[#070B19] shadow-[3px_3px_0px_#070B19]'
                          : 'bg-[var(--bg-surface)] text-[var(--text-main)] border-[var(--border)] hover:border-[var(--crimson)]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={modeTab === 'LIMINAL // OPW' ? 'text-white font-black' : 'text-[var(--crimson)] font-black'}
                      >
                        ✦
                      </span>
                      <span>VÙNG NHIỄU SÓNG ({liminalCount})</span>
                      <small className="opacity-80 font-tech text-[10px] hidden sm:inline">
                        GLITCH REALM // 異常領域
                      </small>
                    </button>

                    <button
                      role="tab"
                      type="button"
                      aria-selected={modeTab === 'CONTAMINATED // 18+'}
                      data-testid="contaminated-mode-tab"
                      onClick={() => setModeTab('CONTAMINATED // 18+')}
                      className={`px-3.5 py-2 font-pixel text-xs sm:text-[13px] font-bold border-2 inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                        modeTab === 'CONTAMINATED // 18+'
                          ? 'bg-[#18040E] text-[#FFE4E6] border-[#E11D48] shadow-[3px_3px_0px_#E11D48]'
                          : 'bg-[var(--bg-surface)] text-[var(--text-main)] border-[var(--border)] hover:border-[#E11D48]'
                      }`}
                    >
                      {hasContaminatedAccess ? (
                        <span aria-hidden="true" className="text-[#E11D48] font-black">
                          ☣
                        </span>
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
                      )}
                      <span>
                        TẦN SỐ Ô NHIỄM{hasContaminatedAccess ? ` (${contaminatedCount})` : ' · 18+'}
                      </span>
                      <small className="opacity-80 font-tech text-[10px] hidden sm:inline">
                        CONTAMINATED // 汚染波長
                      </small>
                    </button>

                    {hasDreamweaverAccess && (
                      <button
                        role="tab"
                        type="button"
                        aria-selected={modeTab === 'DREAMWEAVER'}
                        data-testid="dreamweaver-mode-tab"
                        onClick={() => setModeTab('DREAMWEAVER')}
                        className={`px-3.5 py-2 font-pixel text-xs sm:text-[13px] font-bold border-2 inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                          modeTab === 'DREAMWEAVER'
                            ? 'bg-[#5B21B6] text-[#F5F3FF] border-[#070B19] shadow-[3px_3px_0px_#070B19]'
                            : 'bg-[var(--bg-surface)] text-[#5B21B6] dark:text-[#DDD6FE] border-[#6D28D9] hover:bg-[#5B21B6] hover:text-white'
                        }`}
                      >
                        <Moon className="w-3.5 h-3.5 shrink-0" />
                        <span>KẺ DỆT MỘNG ({dreamweaverCount})</span>
                        <small className="opacity-80 font-tech text-[10px] hidden sm:inline">
                          DREAMWEAVER // 夢織専用
                        </small>
                      </button>
                    )}

                    {authUser && (
                      <button
                        role="tab"
                        type="button"
                        aria-selected={modeTab === 'SAVED'}
                        onClick={() => setModeTab('SAVED')}
                        className={`px-3.5 py-2 font-pixel text-xs sm:text-[13px] font-bold border-2 inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                          modeTab === 'SAVED'
                            ? 'bg-[#002BFF] text-white border-[#070B19] shadow-[3px_3px_0px_#070B19]'
                            : 'bg-[var(--bg-surface)] text-[var(--text-main)] border-[var(--border)] hover:border-[var(--cobalt)]'
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5 shrink-0" />
                        <span>ĐÃ LƯU ({savedDisplayIds.length})</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Right Column (.hero-right): Custom Owner Display Image or Default Liquid-Chrome Traffic Signage SVG */}
                <div className="relative border-t-2 lg:border-t-0 lg:border-l-2 border-[var(--border)] bg-gradient-to-br from-[#002BFF] via-[#1D4ED8] to-[#070B19] p-3.5 flex items-center justify-center min-h-[210px]">
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setOwnerPortalInitialTab('hero');
                        setIsOwnerPortalOpen(true);
                      }}
                      className="absolute top-2.5 right-2.5 z-20 px-2 py-1 bg-[#040712]/80 hover:bg-white hover:text-[#002BFF] border border-white/50 text-white font-tech text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                    >
                      <Pencil className="w-2.5 h-2.5" />
                      <span>Sửa ảnh</span>
                    </button>
                  )}
                  {resolvedHeroDisplayUrl && !heroImgFailed ? (
                    <div className="relative w-full h-full min-h-[205px] max-h-[260px] border-2 border-white/60 bg-[#070B19] overflow-hidden">
                      <div
                        className="w-full h-full"
                        style={{
                          transform: heroDisplayStyle.transform,
                          transformOrigin: heroDisplayStyle.transformOrigin,
                        }}
                      >
                        <img
                          src={resolvedHeroDisplayUrl}
                          alt="Ảnh hiển thị Đại Sảnh Tần Số Đèn Đường Thứ 7"
                          referrerPolicy="no-referrer"
                          onError={() => setHeroImgFailed(true)}
                          style={{
                            objectFit: heroDisplayStyle.objectFit,
                            objectPosition: heroDisplayStyle.objectPosition,
                          }}
                          className="w-full h-full"
                        />
                      </div>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-gradient-to-t from-[#040712]/90 via-[#040712]/50 to-transparent flex items-center justify-between font-tech text-[10px] text-white"
                      >
                        <span className="font-bold">通行、標識につき。</span>
                        <span className="text-[#FF85A1]">✦ SERAPH-06</span>
                      </div>
                    </div>
                  ) : (
                    <svg viewBox="0 0 320 220" width="100%" height="205" aria-hidden="true">
                      <defs>
                        <linearGradient id="heroChrome" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#FFFFFF" />
                          <stop offset="45%" stopColor="#94A3B8" />
                          <stop offset="70%" stopColor="#002BFF" />
                          <stop offset="100%" stopColor="#F8FAFC" />
                        </linearGradient>
                      </defs>
                      <circle cx="230" cy="70" r="56" stroke="#FFFFFF" strokeWidth="1.5" strokeDasharray="5 4" fill="none" opacity="0.6" />
                      <circle cx="230" cy="70" r="32" stroke="#38BDF8" strokeWidth="6" fill="none" opacity="0.8" />
                      <line x1="230" y1="15" x2="230" y2="220" stroke="#070B19" strokeWidth="10" />
                      <line x1="185" y1="45" x2="275" y2="45" stroke="#070B19" strokeWidth="5" />
                      <line x1="195" y1="72" x2="265" y2="72" stroke="#070B19" strokeWidth="4" />
                      <path d="M0 28 Q110 85 190 45 M0 55 Q120 110 270 45 M0 82 Q130 120 200 72" stroke="#E0F2FE" strokeWidth="1.4" fill="none" opacity="0.8" />
                      <path d="M10 15 L140 5 L85 45 L160 65 L35 78 Z" fill="url(#heroChrome)" opacity="0.88" />
                      <g transform="translate(86, 108)">
                        <circle cx="0" cy="0" r="33" fill="#002BFF" stroke="#FFFFFF" strokeWidth="3.5" />
                        <path d="M12 16 L12 -2 Q12 -10 2 -10 L-8 -10 L-8 -18 L-22 -6 L-8 6 L-8 -2 L2 -2 Q4 -2 4 0 L4 16 Z" fill="#FFFFFF" />
                      </g>
                      <g transform="translate(154, 80)">
                        <circle cx="0" cy="0" r="20" fill="#002BFF" stroke="#E11D48" strokeWidth="6" />
                        <line x1="-13" y1="-13" x2="13" y2="13" stroke="#E11D48" strokeWidth="5" />
                      </g>
                      <g transform="translate(148, 162)">
                        <polygon points="0,-32 34,26 -34,26" fill="#002BFF" stroke="#FFFFFF" strokeWidth="3" strokeLinejoin="round" />
                        <path d="M-15 6 Q0 -8 15 6 Q0 20 -15 6 Z" fill="#FFFFFF" />
                        <circle cx="0" cy="6" r="4.5" fill="#002BFF" />
                        <circle cx="0" cy="6" r="2" fill="#E11D48" />
                      </g>
                      <path d="M42 150 L45 162 L57 165 L45 168 L42 180 L39 168 L27 165 L39 162 Z" fill="#E11D48" />
                      <path d="M280 120 L282 128 L290 130 L282 132 L280 140 L278 132 L270 130 L278 128 Z" fill="#E11D48" />
                      <text x="14" y="206" fill="#FFFFFF" fontFamily="Noto Sans JP, sans-serif" fontWeight="900" fontSize="14">
                        通行、標識につき。
                      </text>
                    </svg>
                  )}
                </div>
              </div>

              {/* Optional 04:44 Broadcast Banner */}
              {twilightBroadcastBanner && (
                <div
                  role="status"
                  aria-live="polite"
                  className="px-4 py-3 bg-[#070B19] text-white border-t-2 border-[var(--border)] flex items-start justify-between gap-3"
                >
                  <div className="space-y-0.5 text-xs leading-relaxed">
                    <div className="font-tech text-[10px] text-[#38BDF8] font-bold">
                      ✦ PHÁT SÓNG CỘT ĐIỆN SỐ 00 · 04:44 SÁNG
                    </div>
                    <p>{twilightBroadcastBanner}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTwilightBroadcastBanner(null)}
                    aria-label="Đóng thông báo phát sóng"
                    className="text-slate-400 hover:text-white p-1 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </section>

            {/* Search & Custom Tag Filter Retro Panel (hidden when viewing locked Contaminated Quarantine Gate) */}
            {!(modeTab === 'CONTAMINATED // 18+' && !hasContaminatedAccess) && (
              <section
                aria-label="Tìm kiếm và lọc tần số"
                className="retro-box p-4 my-5 space-y-3"
              >
                <div className="flex flex-wrap gap-2.5 items-center">
                  {/* > Prompt Search Input */}
                  <div className="relative flex-1 min-w-[220px]">
                    <label htmlFor="archive-search-input" className="sr-only">
                      Tìm tên nhân vật, mã hiệu (#SRPH), điển tích, tác giả hoặc #nhãn
                    </label>
                    <span
                      aria-hidden="true"
                      className="absolute left-3 top-1/2 -translate-y-1/2 font-tech font-bold text-[var(--cobalt)] pointer-events-none"
                    >
                      &gt;
                    </span>
                    <input
                      id="archive-search-input"
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm tên nhân vật, mã hiệu (#SRPH), điển tích, tác giả hoặc #nhãn..."
                      className="w-full py-2 pl-7 pr-8 bg-[var(--bg-sub)] border-2 border-[var(--border)] text-[var(--text-main)] font-tech text-xs sm:text-[12.5px] focus:border-[var(--crimson)] focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Xóa từ khóa tìm kiếm"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--crimson)] font-pixel text-sm font-bold"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Compact Anomaly Level Filters & Loa 04:44 */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ANOMALY_LEVELS.map((lvl) => {
                      const active = anomalyFilter === lvl.id;
                      return (
                        <button
                          key={lvl.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setAnomalyFilter((prev) => (prev === lvl.id ? null : lvl.id))
                          }
                          title={lvl.desc}
                          className={`px-2.5 py-2 font-pixel text-xs font-bold border-2 transition-colors whitespace-nowrap ${
                            active
                              ? lvl.id === 'Seraphic'
                                ? 'bg-[#E11D48] text-white border-[#070B19] shadow-[2px_2px_0px_#070B19]'
                                : 'bg-[#002BFF] text-white border-[#070B19] shadow-[2px_2px_0px_#070B19]'
                              : 'bg-[var(--bg-surface)] text-[var(--text-main)] border-[var(--border)] hover:border-[var(--crimson)]'
                          }`}
                        >
                          Cấp {formatAnomalyLabel(lvl.id)}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={handleTriggerTwilightBroadcast}
                      title="Nghe tín hiệu Loa Cột Điện 04:44"
                      className="px-2.5 py-2 border-2 border-[var(--border)] bg-[var(--bg-sub)] text-[var(--text-main)] hover:bg-[var(--cobalt)] hover:text-white font-pixel text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Radio className="w-3.5 h-3.5 text-[var(--crimson)]" />
                      <span>LOA 04:44</span>
                    </button>
                  </div>

                  {/* Owner-only Quick New Tag Input & Tag Manager Toggle */}
                  {isOwner && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <form onSubmit={handleCreateFilterTag} className="flex gap-1.5 shrink-0">
                        <label htmlFor="filter-new-tag-input" className="sr-only">
                          Tạo nhãn mới
                        </label>
                        <input
                          id="filter-new-tag-input"
                          type="text"
                          value={filterNewTagInput}
                          onChange={(e) => setFilterNewTagInput(e.target.value)}
                          placeholder="+ Tạo nhãn mới..."
                          className="w-40 sm:w-44 py-2 px-2.5 bg-[var(--bg-surface)] border-2 border-[var(--border)] text-[var(--text-main)] font-tech text-xs focus:border-[var(--crimson)] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="px-3 py-2 bg-[#002BFF] text-white border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] hover:bg-[#1D4ED8] font-pixel text-xs font-bold whitespace-nowrap"
                        >
                          THÊM NHÃN
                        </button>
                      </form>

                      <button
                        type="button"
                        aria-expanded={isManagingTags}
                        onClick={() => setIsManagingTags((prev) => !prev)}
                        className={`px-2.5 py-2 border-2 font-pixel text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                          isManagingTags
                            ? 'bg-[#E11D48] text-white border-[#070B19] shadow-[2px_2px_0px_#070B19]'
                            : 'bg-[var(--bg-surface)] text-[var(--text-main)] border-[var(--border)] hover:border-[var(--crimson)]'
                        }`}
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>{isManagingTags ? 'ĐÓNG SỬA NHÃN' : 'SỬA / XÓA NHÃN'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Owner-only Inline Tag Rename / Delete Drawer */}
                {isOwner && isManagingTags && (
                  <TagManagerPanel
                    compact
                    tags={availableTags}
                    entities={entities}
                    onRenameTag={handleRenameTag}
                    onDeleteTag={handleDeleteTag}
                  />
                )}

                {/* Tags Row (.tags-row) */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-dashed border-[#002BFF]/35 dark:border-[#38BDF8]/35">
                  <span className="font-tech text-[11px] font-bold text-[var(--text-muted)] mr-1">
                    NHÃN://
                  </span>
                  {availableTags.map((tag) => {
                    const isSelected = selectedTags.some(
                      (t) => t.toLowerCase() === tag.toLowerCase()
                    );
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleFilterTag(tag)}
                        aria-pressed={isSelected}
                        className={`px-2.5 py-1 font-tech text-[11px] border transition-all whitespace-nowrap ${
                          isSelected
                            ? 'bg-[#002BFF] text-white border-[#070B19] shadow-[2px_2px_0px_#E11D48] font-bold'
                            : 'bg-[var(--bg-sub)] text-[var(--text-main)] border-[var(--border)] hover:border-[var(--crimson)] hover:text-[var(--crimson)]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}

                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="ml-1.5 font-tech text-[11px] font-bold text-[var(--crimson)] underline whitespace-nowrap"
                    >
                      [Xóa bộ lọc ({activeFilterCount})]
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* Status Bar matching prototype (.status-bar) */}
            <div className="flex flex-wrap items-center justify-between gap-2 mt-3 mb-2 font-tech text-[11px] text-[var(--text-muted)]">
              <div>{sectorStatusLabel}</div>
              <div className="tabular-nums">
                <span className="text-[var(--crimson)]">✦</span>{' '}
                <span>
                  {modeTab === 'CONTAMINATED // 18+' && !hasContaminatedAccess
                    ? 'TRUY CẬP BỊ NIÊM PHONG · CẦN DUYỆT 18+'
                    : `${filteredEntities.length} THỰC THỂ TÌM THẤY`}
                </span>
              </div>
            </div>

            {/* Entity Grid (.entity-grid) or Quarantine Gate for Unverified Contaminated Access */}
            <section id="entity-grid" aria-label="Danh mục tần số thực thể">
              {modeTab === 'CONTAMINATED // 18+' && !hasContaminatedAccess ? (
                <div
                  data-testid="contaminated-quarantine-gate"
                  className="retro-box overflow-hidden my-2 border-[#E11D48]"
                >
                  <div className="px-4 py-1.5 bg-[#18040E] text-[#FFE4E6] border-b-2 border-[#E11D48] flex items-center justify-between gap-2 font-tech text-xs font-bold">
                    <span>SECURITY://CONTAMINATED_SECTOR_18+.LOCKED</span>
                    <span className="px-1.5 py-0.5 bg-[#E11D48] text-white text-[10px]">
                      CHỈ DÀNH CHO TÀI KHOẢN ĐÃ DUYỆT 18+
                    </span>
                  </div>

                  <div className="p-4 sm:p-5 bg-[var(--bg-surface)] text-center space-y-3">
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <div className="w-9 h-9 border-2 border-[#E11D48] bg-[#18040E] text-[#FFE4E6] flex items-center justify-center shadow-[3px_3px_0px_#E11D48] shrink-0">
                        <Lock className="w-4 h-4" />
                      </div>
                      <h2 className="font-pixel text-xl sm:text-2xl font-bold text-[#E11D48]">
                        ERR 403 // KHU VỰC TẦN SỐ Ô NHIỄM BỊ NIÊM PHONG
                      </h2>
                    </div>

                    <p className="text-xs sm:text-[13px] text-[var(--text-muted)] max-w-2xl mx-auto leading-relaxed">
                      Các hồ sơ thuộc phân loại <strong>Tần Số Ô Nhiễm (CONTAMINATED // 汚染波長)</strong> được bảo vệ ở cấp độ máy chủ. Chỉ tài khoản đã gửi <strong>ảnh minh chứng độ tuổi</strong> trong mục <strong>[?] NHÂN TÍNH</strong> và được <strong>Chủ Quán duyệt trong Hòm Thư</strong> mới được phép truy cập.
                    </p>

                    <div className="max-w-xl mx-auto px-3 py-2 bg-[var(--bg-sub)] border border-dashed border-[var(--border)] text-xs flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                      <span className="font-tech text-[10px] font-bold text-[var(--cobalt)]">
                        TRẠNG THÁI HIỆN TẠI:
                      </span>
                      <span className="font-pixel text-sm font-bold text-[var(--text-main)]">
                        {!authUser
                          ? 'CHƯA ĐĂNG NHẬP TÀI KHOẢN NGƯỜI SANG ĐƯỜNG'
                          : formatAgeVerificationStatusLabel(verificationStatus)}
                      </span>
                      {verificationStatus === 'rejected' && ageVerificationRecord?.ownerReply && (
                        <p className="w-full text-xs text-[#E11D48] pt-0.5 inline-flex items-center gap-1 justify-center">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Phản hồi Chủ Quán: {ageVerificationRecord.ownerReply}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setIsRealityCheckOpen(true)}
                        data-testid="quarantine-open-verify-btn"
                        className="px-4 py-2 bg-[#E11D48] text-white border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] hover:bg-[#BE123C] font-pixel text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          {verificationStatus === 'pending'
                            ? 'XEM TRẠNG THÁI XÁC MINH [⏳]'
                            : 'MỞ [?] NHÂN TÍNH · GỬI MINH CHỨNG 18+'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setModeTab('ALL')}
                        className="px-4 py-2 bg-[var(--bg-surface)] text-[var(--text-main)] border-2 border-[var(--border)] hover:border-[var(--cobalt)] font-pixel text-xs sm:text-sm font-bold"
                      >
                        QUAY VỀ TẤT CẢ TẦN SỐ
                      </button>
                    </div>
                  </div>
                </div>
              ) : filteredEntities.length === 0 ? (
                <EmptyArchiveState onReset={resetAllFilters} />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[18px]">
                  {filteredEntities.map((entity) => {
                    const stabilitySummary = entityStabilityMap[entity.id.toUpperCase()];
                    return (
                      <EntityCard
                        key={entity.id}
                        entity={entity}
                        isOwner={isOwner}
                        isSaved={savedDisplayIdSet.has(entity.id.toUpperCase())}
                        likeCount={stabilitySummary?.likeCount ?? 0}
                        hasLiked={stabilitySummary?.hasLiked ?? false}
                        isLiking={likingEntityId === entity.id}
                        onToggleLike={handleQuickToggleEntityLike}
                        isRevealed={activeEntity?.id === entity.id}
                        onEdit={(ent) => {
                          setEditingEntity(ent);
                          setPrefillDraft(null);
                          setIsRegisterOpen(true);
                        }}
                        onSelect={(ent) => setActiveEntity(ent)}
                        onTagClick={(tag) => {
                          if (!selectedTags.some((t) => t.toLowerCase() === tag.toLowerCase())) {
                            setSelectedTags((prev) => [...prev, tag]);
                          }
                        }}
                      />
                    );
                  })}
                </div>
              )}
            </section>
          </main>

          {/* Footer matching attached prototype */}
          <footer className="border-t-2 border-[var(--border)] bg-[var(--bg-surface)] pt-4 pb-20 sm:pb-4 relative z-10 font-tech text-[11px] text-[var(--text-muted)]">
            <div className="max-w-[1220px] w-full mx-auto px-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <strong className="text-[var(--cobalt)] font-pixel text-sm">
                  TẦN SỐ ĐÈN ĐƯỜNG THỨ 7
                </strong>{' '}
                — DENCHUU PROTOCOL // SERAPH-06
              </div>
              <div className="flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => setIsGuideOpen(true)}
                  className="hover:text-[var(--cobalt)] underline"
                >
                  Hướng Dẫn (Google Docs)
                </button>
                <button
                  type="button"
                  onClick={() => setHasEnteredArchive(false)}
                  className="hover:text-[var(--cobalt)] underline"
                >
                  Cổng Vào 04:44
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setOwnerPortalInitialTab('bg');
                      setIsOwnerPortalOpen(true);
                    }}
                    className="text-[var(--cobalt)] hover:text-[var(--crimson)] underline font-bold"
                  >
                    Chỉnh Ảnh Nền
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOwnerPortalOpen(true)}
                  className="text-[var(--crimson)] underline"
                >
                  {isOwner ? 'Quản Trị Chủ Quán' : 'Cổng Chủ Quán'}
                </button>
                <span className="text-[var(--crimson)] font-bold">✦ 6-WINGS PROTOCOL</span>
              </div>
            </div>
          </footer>
        </div>
      )}

      {/* Floating Audio Ambience Widget */}
      <AmbienceSynthWidget
        hiddenWhenModalOpen={anyModalOpen || !hasEnteredArchive}
        defaultPreset={selectedBgm}
        defaultVolume={siteConfig.bgmVolume}
      />

      {/* Shared Modals */}
      <EntityDetailModal
        entity={activeEntity}
        onClose={() => setActiveEntity(null)}
        user={authUser}
        isOwner={isOwner}
        passerbyProfile={passerbyProfile}
        isSaved={Boolean(activeEntity && savedDisplayIdSet.has(activeEntity.id.toUpperCase()))}
        siteGuideDocUrl={siteConfig.guideDocUrl}
        siteAiStudioUrl={siteConfig.aiStudioUrl}
        onSignInPasserby={async () => {
          await signInWithGooglePasserby();
        }}
        onOpenPasserbyProfile={() => {
          setPasserbyModalInitialTab('profile');
          setIsPasserbyModalOpen(true);
        }}
        onToggleSaveEntity={async (ent, currentlySaved) => {
          await toggleSaveEntityInCloud(ent, currentlySaved);
        }}
        onLikeChange={handleEntityLikeSynced}
        onEditEntity={(ent) => {
          setActiveEntity(null);
          setEditingEntity(ent);
          setPrefillDraft(null);
          setIsRegisterOpen(true);
        }}
        onDeleteEntity={handleDeleteEntity}
      />

      <PasserbyProfileModal
        isOpen={isPasserbyModalOpen}
        onClose={() => setIsPasserbyModalOpen(false)}
        user={authUser}
        isOwner={isOwner}
        isDreamweaver={isDreamweaver}
        dreamweaverRequestStatus={dreamweaverRequestStatus}
        profile={passerbyProfile}
        savedRecords={savedRecords}
        entities={entities}
        initialTab={passerbyModalInitialTab}
        onSignIn={async () => {
          await signInWithGooglePasserby();
        }}
        onSignOut={async () => {
          await signOutOwner();
        }}
        onSaveProfile={async (draft) => {
          const updated = await savePasserbyProfileToCloud(draft);
          setPasserbyProfile(updated);
        }}
        onOpenEntity={(ent) => {
          setHasEnteredArchive(true);
          setActiveEntity(ent);
        }}
        onRemoveSaved={async (ent) => {
          await toggleSaveEntityInCloud(ent, true);
        }}
        onOpenDreamweaverRequest={() => {
          setIsDreamweaverRequestOpen(true);
        }}
      />

      <RegisterEntityModal
        isOpen={isRegisterOpen}
        onClose={() => {
          setIsRegisterOpen(false);
          setEditingEntity(null);
        }}
        isOwner={isOwner}
        availableTags={availableTags}
        editingEntity={editingEntity}
        prefillDraft={prefillDraft}
        onSaveEntity={handleSaveEntity}
      />

      <OwnerAdminModal
        isOpen={isOwnerPortalOpen}
        onClose={() => {
          setIsOwnerPortalOpen(false);
          setOwnerPortalInitialTab(null);
          setOwnerPortalInitialSection('config');
        }}
        user={authUser}
        isOwner={isOwner}
        isCloudSynced={isCloudSynced}
        siteConfig={siteConfig}
        entities={entities}
        availableTags={availableTags}
        initialDisplayTab={ownerPortalInitialTab}
        initialSection={ownerPortalInitialSection}
        ageVerifications={ownerAgeVerifications}
        dreamweavers={ownerDreamweavers}
        dreamweaverRequests={ownerDreamweaverRequests}
        dreamweaverEntityCount={dreamweaverEntities.length}
        onSignInOwner={async () => {
          await signInWithGoogleOwner();
        }}
        onSignOutOwner={async () => {
          await signOutOwner();
        }}
        onSaveSiteConfig={async (nextCfg) => {
          setSiteConfig(nextCfg);
          await saveSiteConfigToCloud(nextCfg);
        }}
        onSeedCloudArchive={async () => {
          await seedInitialArchiveToCloud(SEED_ENTITIES, siteConfig);
        }}
        onOpenNewEntity={() => {
          setEditingEntity(null);
          setPrefillDraft(null);
          setIsRegisterOpen(true);
        }}
        onAddTag={handleAddTag}
        onRenameTag={handleRenameTag}
        onDeleteTag={handleDeleteTag}
        onReviewVerification={async (targetUid, decision, reply) => {
          await reviewAgeVerificationInCloud(targetUid, decision, reply);
        }}
        onRedactVerificationProof={async (targetUid) => {
          await redactAgeVerificationProofInCloud(targetUid);
        }}
        onDeleteVerification={async (targetUid) => {
          await deleteAgeVerificationInCloud(targetUid);
        }}
        onGrantDreamweaver={async (input) => {
          await grantDreamweaverRoleInCloud(input);
        }}
        onToggleDreamweaverActive={async (email, active) => {
          await toggleDreamweaverActiveInCloud(email, active);
        }}
        onRevokeDreamweaver={async (email) => {
          await revokeDreamweaverRoleInCloud(email);
        }}
        onReviewDreamweaverRequest={async (req, decision, reply) => {
          await reviewDreamweaverRequestInCloud(req, decision, reply);
        }}
        onDeleteDreamweaverRequest={async (targetUid) => {
          await deleteDreamweaverRequestInCloud(targetUid);
        }}
      />

      <GuideDocModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        guideDocUrl={siteConfig.guideDocUrl}
        aiStudioUrl={siteConfig.aiStudioUrl}
        isOwner={isOwner}
        onOpenOwnerPortal={() => {
          setOwnerPortalInitialSection('config');
          setIsOwnerPortalOpen(true);
        }}
      />

      <RealityCheckModal
        isOpen={isRealityCheckOpen}
        onClose={() => setIsRealityCheckOpen(false)}
        user={authUser}
        isOwner={isOwner}
        profile={passerbyProfile}
        verificationRecord={ageVerificationRecord}
        pendingInboxCount={pendingInboxCount}
        onSignIn={async () => {
          await signInWithGooglePasserby();
        }}
        onSubmitProof={async (draft) => {
          await submitAgeVerificationProof(draft);
        }}
        onWithdrawRequest={async () => {
          await withdrawAgeVerificationRequest();
        }}
        onEnterContaminated={() => {
          setModeTab('CONTAMINATED // 18+');
        }}
        onOpenOwnerInbox={() => {
          setOwnerPortalInitialTab(null);
          setOwnerPortalInitialSection('inbox');
          setIsOwnerPortalOpen(true);
        }}
      />

      <DreamweaverRequestModal
        isOpen={isDreamweaverRequestOpen}
        onClose={() => setIsDreamweaverRequestOpen(false)}
        user={authUser}
        isOwner={isOwner}
        isDreamweaver={isDreamweaver}
        profile={passerbyProfile}
        requestRecord={dreamweaverRequestRecord}
        pendingOwnerRequestCount={pendingDreamweaverRequestCount}
        onSignIn={async () => {
          await signInWithGooglePasserby();
        }}
        onSubmitRequest={async (draft) => {
          await submitDreamweaverAccessRequest(draft);
        }}
        onWithdrawRequest={async () => {
          await withdrawDreamweaverAccessRequest();
        }}
        onEnterDreamweaverTab={() => {
          setModeTab('DREAMWEAVER');
        }}
        onOpenOwnerDreamweaverManager={() => {
          setOwnerPortalInitialTab(null);
          setOwnerPortalInitialSection('dreamweavers');
          setIsOwnerPortalOpen(true);
        }}
      />

      <Dreamscape3DModal
        isOpen={is3DOpen}
        onClose={() => setIs3DOpen(false)}
        initialTheme={theme}
        entities={entities}
        onSelectEntity={(ent) => {
          setHasEnteredArchive(true);
          setActiveEntity(ent);
        }}
      />
    </>
  );
}
