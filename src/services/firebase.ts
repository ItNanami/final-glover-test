import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AgeVerificationRequest,
  AgeVerificationSubmissionDraft,
  DreamweaverAccessRequest,
  DreamweaverGrant,
  DreamweaverRequestSubmissionDraft,
  Entity,
  EntityComment,
  EntityDraft,
  EntityMode,
  EntityStabilitySummary,
  EntityVisibility,
  PasserbyProfile,
  PasserbyProfileDraft,
  SavedEntityRecord,
  SiteConfig,
} from '../types';
import {
  buildDefaultPasserbyProfile,
  clampInt,
  DREAMWEAVER_EMAIL_REGEX,
  isContaminatedEntity,
  isDreamweaverEntity,
  isValidProofImageDataUrl,
  normalizeCallsign,
  normalizeDreamweaverEmail,
  normalizeEntityVisibility,
  sanitizeDisplayImageUrl,
  sanitizeHttpsUrl,
  validateAgeVerificationDraft,
  validateCommentContent,
  validateDreamweaverGrantInput,
  validateDreamweaverRequestDraft,
} from '../utils/archiveLogic';

export const OWNER_EMAIL = 'qtieu9473@gmail.com';

export const firebaseApp =
  getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

export const db = getFirestore(
  firebaseApp,
  firebaseConfig.firestoreDatabaseId
);

export const auth = getAuth(firebaseApp);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate connection to Firestore on boot
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export function isVerifiedOwnerUser(user: User | null | undefined): boolean {
  if (!user) return false;
  return Boolean(
    user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === OWNER_EMAIL.toLowerCase()
  );
}

export function subscribeAuthState(
  callback: (state: { authReady: boolean; user: User | null; isOwner: boolean }) => void
) {
  return onAuthStateChanged(auth, (user) => {
    callback({
      authReady: true,
      user,
      isOwner: isVerifiedOwnerUser(user),
    });
  });
}

export async function signInWithGoogleOwner(): Promise<{ user: User; isOwner: boolean }> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  const isOwner = isVerifiedOwnerUser(result.user);

  // Register owner UID in /admins/{uid} if verified owner and not yet recorded
  if (isOwner) {
    const adminPath = `admins/${result.user.uid}`;
    try {
      const snap = await getDoc(doc(db, 'admins', result.user.uid));
      if (!snap.exists()) {
        await setDoc(doc(db, 'admins', result.user.uid), {
          uid: result.user.uid,
          role: 'owner',
          createdAt: serverTimestamp(),
        });
      }
    } catch {
      // Bootstrapped email check in rules already grants owner access
      void adminPath;
    }
  }

  return { user: result.user, isOwner };
}

export async function signOutOwner(): Promise<void> {
  await auth.signOut();
}

export function toFirestoreEntityDocId(displayId: string): string {
  const cleaned = displayId.replace(/^#+/, '').replace(/[^a-zA-Z0-9_-]/g, '-');
  return cleaned.slice(0, 120) || `SRPH-${Date.now()}`;
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

export function getEntityCollectionName(
  mode?: EntityMode,
  visibility?: EntityVisibility
): 'entities' | 'contaminatedEntities' | 'dreamweaverEntities' {
  if (isDreamweaverEntity(visibility)) return 'dreamweaverEntities';
  return isContaminatedEntity(mode) ? 'contaminatedEntities' : 'entities';
}

export function parseEntityDoc(
  raw: Record<string, unknown>,
  defaultVisibility: EntityVisibility = 'public'
): Entity {
  return {
    id: String(raw.id || '#SRPH-000'),
    name: String(raw.name || ''),
    jpSubtitle: typeof raw.jpSubtitle === 'string' ? raw.jpSubtitle : undefined,
    mode:
      raw.mode === 'CONTAMINATED // 18+'
        ? 'CONTAMINATED // 18+'
        : raw.mode === 'LIMINAL // OPW'
          ? 'LIMINAL // OPW'
          : 'VESSEL // 1:1',
    visibility:
      raw.visibility === 'dreamweaver' || raw.visibility === 'public'
        ? raw.visibility
        : defaultVisibility,
    anomalyClass:
      raw.anomalyClass === 'Seraphic' || raw.anomalyClass === 'Euclid' || raw.anomalyClass === 'Safe'
        ? raw.anomalyClass
        : 'Euclid',
    syncRate: typeof raw.syncRate === 'number' ? raw.syncRate : 90,
    tagline: String(raw.tagline || ''),
    appearance: String(raw.appearance || ''),
    personality: String(raw.personality || ''),
    lore: String(raw.lore || ''),
    greeting: String(raw.greeting || ''),
    secretThought: typeof raw.secretThought === 'string' ? raw.secretThought : undefined,
    author: String(raw.author || 'ĐIỂN_QUAN'),
    coordinates: String(raw.coordinates || '35.7101° B · 139.8107° Đ'),
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : ['#Chí-Thiên'],
    avatarUrl: sanitizeDisplayImageUrl(typeof raw.avatarUrl === 'string' ? raw.avatarUrl : undefined),
    avatarPosX: typeof raw.avatarPosX === 'number' ? clampInt(raw.avatarPosX, 0, 100, 50) : undefined,
    avatarPosY: typeof raw.avatarPosY === 'number' ? clampInt(raw.avatarPosY, 0, 100, 50) : undefined,
    avatarScale:
      typeof raw.avatarScale === 'number' ? clampInt(raw.avatarScale, 100, 250, 100) : undefined,
    avatarFit: raw.avatarFit === 'contain' ? 'contain' : raw.avatarFit === 'cover' ? 'cover' : undefined,
    videoUrl: typeof raw.videoUrl === 'string' ? raw.videoUrl : undefined,
    aiStudioUrl: sanitizeHttpsUrl(typeof raw.aiStudioUrl === 'string' ? raw.aiStudioUrl : undefined),
    guideDocUrl: sanitizeHttpsUrl(typeof raw.guideDocUrl === 'string' ? raw.guideDocUrl : undefined),
    svgArtVariant:
      raw.svgArtVariant === 'chrome-signage' ||
      raw.svgArtVariant === 'klein-wings' ||
      raw.svgArtVariant === 'riso-ophanim' ||
      raw.svgArtVariant === 'ocular-semaphore' ||
      raw.svgArtVariant === 'pole-labyrinth' ||
      raw.svgArtVariant === 'seraph-sigil'
        ? raw.svgArtVariant
        : undefined,
    isPublished: raw.isPublished !== false,
    ownerId: typeof raw.ownerId === 'string' ? raw.ownerId : undefined,
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

function clampStr(str: string, min: number, max: number, fallback: string): string {
  const trimmed = str.trim();
  const base = trimmed.length >= min ? trimmed : fallback;
  return base.slice(0, max);
}

function buildSanitizedEntityFields(
  entityIdCode: string,
  draft: EntityDraft,
  coordinates: string,
  forUpdate = false
): Record<string, unknown> {
  const safeId = /^#[A-Z0-9-]+$/.test(entityIdCode.toUpperCase())
    ? entityIdCode.toUpperCase().slice(0, 24)
    : '#SRPH-050';

  const safeTags = (draft.tags || [])
    .map((t) => String(t).trim().slice(0, 40))
    .filter((t) => t.length >= 2)
    .slice(0, 15);

  const payload: Record<string, unknown> = {
    id: safeId,
    name: clampStr(draft.name, 2, 120, 'Thực Thể Vô Danh'),
    mode:
      draft.mode === 'CONTAMINATED // 18+'
        ? 'CONTAMINATED // 18+'
        : draft.mode === 'LIMINAL // OPW'
          ? 'LIMINAL // OPW'
          : 'VESSEL // 1:1',
    visibility: normalizeEntityVisibility(draft.visibility),
    anomalyClass:
      draft.anomalyClass === 'Seraphic' || draft.anomalyClass === 'Safe'
        ? draft.anomalyClass
        : 'Euclid',
    syncRate: Math.max(0, Math.min(100, Math.round(Number(draft.syncRate) || 90))),
    tagline: clampStr(draft.tagline, 6, 280, 'Tín hiệu dị thường dưới mạng lưới điện trụ.'),
    appearance: clampStr(
      draft.appearance,
      2,
      1200,
      'Chưa xác định hình tướng vật lý dưới lưới điện cao thế.'
    ),
    personality: clampStr(
      draft.personality,
      2,
      1200,
      'Tĩnh tại, trầm mặc, quan sát từ tầng dây trên cao.'
    ),
    lore: clampStr(
      draft.lore,
      15,
      4000,
      'Hồ sơ lưu trữ thực thể xuất hiện tại giao điểm mộng cảnh và biển báo hoàng hôn.'
    ),
    greeting: clampStr(
      draft.greeting,
      10,
      12000,
      'Tín hiệu đồng điệu vừa mở. Ngươi bước qua vạch sơn trắng để tìm điều gì?'
    ),
    author: clampStr(draft.author, 2, 60, 'ĐIỂN_QUAN'),
    coordinates: clampStr(coordinates, 3, 60, '35.7101° B · 139.8107° Đ'),
    tags: safeTags.length > 0 ? safeTags : ['#Chí-Thiên'],
    isPublished: true,
  };

  if (draft.jpSubtitle && draft.jpSubtitle.trim().length >= 1) {
    payload.jpSubtitle = draft.jpSubtitle.trim().slice(0, 120);
  } else if (forUpdate) {
    payload.jpSubtitle = deleteField();
  }

  if (draft.secretThought && draft.secretThought.trim().length >= 4) {
    payload.secretThought = draft.secretThought.trim().slice(0, 800);
  } else if (forUpdate) {
    payload.secretThought = deleteField();
  }

  const cleanAvatarUrl = sanitizeDisplayImageUrl(draft.avatarUrl);
  if (cleanAvatarUrl) {
    payload.avatarUrl = cleanAvatarUrl;
  } else if (forUpdate && !draft.avatarUrl) {
    payload.avatarUrl = deleteField();
  }

  payload.avatarPosX = clampInt(draft.avatarPosX, 0, 100, 50);
  payload.avatarPosY = clampInt(draft.avatarPosY, 0, 100, 50);
  payload.avatarScale = clampInt(draft.avatarScale, 100, 250, 100);
  payload.avatarFit = draft.avatarFit === 'contain' ? 'contain' : 'cover';

  if (
    draft.videoUrl &&
    draft.videoUrl.trim().length >= 1 &&
    draft.videoUrl.trim().length <= 2048 &&
    !draft.videoUrl.startsWith('data:')
  ) {
    payload.videoUrl = draft.videoUrl.trim();
  } else if (forUpdate && !draft.videoUrl) {
    payload.videoUrl = deleteField();
  }

  const cleanAiStudioUrl = sanitizeHttpsUrl(draft.aiStudioUrl);
  if (cleanAiStudioUrl) {
    payload.aiStudioUrl = cleanAiStudioUrl;
  } else if (forUpdate) {
    payload.aiStudioUrl = deleteField();
  }

  const cleanGuideDocUrl = sanitizeHttpsUrl(draft.guideDocUrl);
  if (cleanGuideDocUrl) {
    payload.guideDocUrl = cleanGuideDocUrl;
  } else if (forUpdate) {
    payload.guideDocUrl = deleteField();
  }

  if (
    draft.svgArtVariant === 'chrome-signage' ||
    draft.svgArtVariant === 'klein-wings' ||
    draft.svgArtVariant === 'riso-ophanim' ||
    draft.svgArtVariant === 'ocular-semaphore' ||
    draft.svgArtVariant === 'pole-labyrinth' ||
    draft.svgArtVariant === 'seraph-sigil'
  ) {
    payload.svgArtVariant = draft.svgArtVariant;
  } else if (forUpdate) {
    payload.svgArtVariant = deleteField();
  }

  return payload;
}

export function subscribePublicArchive(
  onEntities: (entities: Entity[] | null) => void,
  onSiteConfig: (config: SiteConfig | null) => void
): () => void {
  const entitiesPath = 'entities';
  const entitiesQuery = query(
    collection(db, entitiesPath),
    where('isPublished', '==', true),
    limit(50)
  );

  const unsubEntities = onSnapshot(
    entitiesQuery,
    (snapshot) => {
      if (snapshot.empty) {
        onEntities(null);
        return;
      }
      const list = snapshot.docs.map((d) => parseEntityDoc(d.data() as Record<string, unknown>));
      list.sort((a, b) => b.id.localeCompare(a.id));
      onEntities(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, entitiesPath);
    }
  );

  const configPath = 'siteConfig/main';
  const unsubConfig = onSnapshot(
    doc(db, 'siteConfig', 'main'),
    (snap) => {
      if (!snap.exists()) {
        onSiteConfig(null);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      onSiteConfig({
        brandTitle: String(d.brandTitle || ''),
        brandSubtitle: String(d.brandSubtitle || ''),
        gateHeadline: String(d.gateHeadline || ''),
        gateSubtext: String(d.gateSubtext || ''),
        gateButtonLabel: String(d.gateButtonLabel || ''),
        heroHeadline: String(d.heroHeadline || ''),
        heroDescription: String(d.heroDescription || ''),
        footerNote: String(d.footerNote || ''),
        defaultTheme:
          d.defaultTheme === 'midnight' || d.defaultTheme === 'risograph'
            ? d.defaultTheme
            : 'daylight',
        bgmPreset:
          d.bgmPreset === 'dusk-organ' || d.bgmPreset === 'rain-wire'
            ? d.bgmPreset
            : 'seraphic-chime',
        bgmVolume: typeof d.bgmVolume === 'number' ? d.bgmVolume : 45,
        customTags: Array.isArray(d.customTags) ? d.customTags.map(String) : [],
        guideDocUrl: sanitizeHttpsUrl(typeof d.guideDocUrl === 'string' ? d.guideDocUrl : undefined),
        aiStudioUrl: sanitizeHttpsUrl(typeof d.aiStudioUrl === 'string' ? d.aiStudioUrl : undefined),
        blueScreenSkyImageUrl: sanitizeDisplayImageUrl(
          typeof d.blueScreenSkyImageUrl === 'string' ? d.blueScreenSkyImageUrl : undefined
        ),
        blueScreenSkyPosX:
          typeof d.blueScreenSkyPosX === 'number'
            ? clampInt(d.blueScreenSkyPosX, 0, 100, 50)
            : undefined,
        blueScreenSkyPosY:
          typeof d.blueScreenSkyPosY === 'number'
            ? clampInt(d.blueScreenSkyPosY, 0, 100, 50)
            : undefined,
        blueScreenSkyScale:
          typeof d.blueScreenSkyScale === 'number'
            ? clampInt(d.blueScreenSkyScale, 100, 250, 100)
            : undefined,
        gateDisplayImageUrl: sanitizeDisplayImageUrl(
          typeof d.gateDisplayImageUrl === 'string' ? d.gateDisplayImageUrl : undefined
        ),
        gateDisplayPosX:
          typeof d.gateDisplayPosX === 'number' ? clampInt(d.gateDisplayPosX, 0, 100, 50) : undefined,
        gateDisplayPosY:
          typeof d.gateDisplayPosY === 'number' ? clampInt(d.gateDisplayPosY, 0, 100, 50) : undefined,
        gateDisplayScale:
          typeof d.gateDisplayScale === 'number'
            ? clampInt(d.gateDisplayScale, 100, 250, 100)
            : undefined,
        heroDisplayImageUrl: sanitizeDisplayImageUrl(
          typeof d.heroDisplayImageUrl === 'string' ? d.heroDisplayImageUrl : undefined
        ),
        heroDisplayPosX:
          typeof d.heroDisplayPosX === 'number' ? clampInt(d.heroDisplayPosX, 0, 100, 50) : undefined,
        heroDisplayPosY:
          typeof d.heroDisplayPosY === 'number' ? clampInt(d.heroDisplayPosY, 0, 100, 50) : undefined,
        heroDisplayScale:
          typeof d.heroDisplayScale === 'number'
            ? clampInt(d.heroDisplayScale, 100, 250, 100)
            : undefined,
        pageBgImageUrl: sanitizeDisplayImageUrl(
          typeof d.pageBgImageUrl === 'string' ? d.pageBgImageUrl : undefined
        ),
        pageBgPosX:
          typeof d.pageBgPosX === 'number' ? clampInt(d.pageBgPosX, 0, 100, 50) : undefined,
        pageBgPosY:
          typeof d.pageBgPosY === 'number' ? clampInt(d.pageBgPosY, 0, 100, 50) : undefined,
        pageBgScale:
          typeof d.pageBgScale === 'number' ? clampInt(d.pageBgScale, 100, 250, 100) : undefined,
        pageBgOpacity:
          typeof d.pageBgOpacity === 'number' ? clampInt(d.pageBgOpacity, 10, 100, 55) : undefined,
        pageBgBlur:
          typeof d.pageBgBlur === 'number' ? clampInt(d.pageBgBlur, 0, 16, 0) : undefined,
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, configPath);
    }
  );

  return () => {
    unsubEntities();
    unsubConfig();
  };
}

export function subscribeContaminatedArchive(
  enabled: boolean,
  onEntities: (entities: Entity[]) => void
): () => void {
  if (!enabled) {
    onEntities([]);
    return () => {};
  }

  const colPath = 'contaminatedEntities';
  const q = query(
    collection(db, colPath),
    where('isPublished', '==', true),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        parseEntityDoc(d.data() as Record<string, unknown>)
      );
      list.sort((a, b) => b.id.localeCompare(a.id));
      onEntities(list);
    },
    (error) => {
      console.error('Contaminated archive snapshot error:', colPath, error);
      onEntities([]);
    }
  );
}

export function subscribeDreamweaverArchive(
  enabled: boolean,
  onEntities: (entities: Entity[]) => void
): () => void {
  if (!enabled) {
    onEntities([]);
    return () => {};
  }

  const colPath = 'dreamweaverEntities';
  const q = query(
    collection(db, colPath),
    where('isPublished', '==', true),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        parseEntityDoc(d.data() as Record<string, unknown>, 'dreamweaver')
      );
      list.sort((a, b) => b.id.localeCompare(a.id));
      onEntities(list);
    },
    (error) => {
      console.error('Dreamweaver archive snapshot error:', colPath, error);
      onEntities([]);
    }
  );
}

export async function saveEntityToCloud(
  displayId: string,
  draft: EntityDraft,
  coordinates: string,
  isExistingUpdate: boolean,
  previousMode?: EntityMode,
  previousVisibility?: EntityVisibility
): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user) || !user) {
    throw new Error('Chỉ Chủ Sở Hữu mới có quyền đăng tải hoặc chỉnh sửa nhân vật.');
  }

  const docId = toFirestoreEntityDocId(displayId);
  const nextVisibility = normalizeEntityVisibility(draft.visibility);
  const targetCollection = getEntityCollectionName(draft.mode, nextVisibility);
  const prevCollection =
    previousMode !== undefined || previousVisibility !== undefined
      ? getEntityCollectionName(previousMode, previousVisibility)
      : targetCollection;
  const path = `${targetCollection}/${docId}`;
  const docRef = doc(db, targetCollection, docId);

  try {
    const movedCollection = isExistingUpdate && prevCollection !== targetCollection;
    if (movedCollection) {
      const createFields = buildSanitizedEntityFields(displayId, draft, coordinates, false);
      await setDoc(docRef, {
        ...createFields,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await deleteDoc(doc(db, prevCollection, docId));
      return;
    }

    const existingSnap = isExistingUpdate ? await getDoc(docRef) : null;
    if (existingSnap && existingSnap.exists()) {
      const updateFields = buildSanitizedEntityFields(displayId, draft, coordinates, true);
      await updateDoc(docRef, {
        ...updateFields,
        ownerId: existingSnap.data().ownerId,
        createdAt: existingSnap.data().createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      const createFields = buildSanitizedEntityFields(displayId, draft, coordinates, false);
      await setDoc(docRef, {
        ...createFields,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isExistingUpdate ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteEntityFromCloud(
  displayId: string,
  mode?: EntityMode,
  visibility?: EntityVisibility
): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user)) {
    throw new Error('Chỉ Chủ Sở Hữu mới có quyền xóa nhân vật.');
  }
  const docId = toFirestoreEntityDocId(displayId);
  const colName = getEntityCollectionName(mode, visibility);
  const path = `${colName}/${docId}`;
  try {
    await deleteDoc(doc(db, colName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSiteConfigToCloud(config: SiteConfig): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user) || !user) {
    throw new Error('Chỉ Chủ Sở Hữu mới có quyền chỉnh sửa cấu hình trang web.');
  }

  const path = 'siteConfig/main';
  const docRef = doc(db, 'siteConfig', 'main');
  const safeTags = (config.customTags || [])
    .map((t) => String(t).trim().slice(0, 40))
    .filter((t) => t.length >= 2)
    .slice(0, 60);

  const sanitized = {
    brandTitle: clampStr(config.brandTitle, 2, 80, 'ĐIỆN TRỤ · CHÍ THIÊN'),
    brandSubtitle: clampStr(
      config.brandSubtitle,
      2,
      160,
      'Thông Hành Yết Thị · Mộng Cảnh Điện Trụ Lưu Trữ Quán'
    ),
    gateHeadline: clampStr(
      config.gateHeadline,
      4,
      180,
      'Tầng Mây Thứ Bảy Dưới Lưới Điện Hoàng Hôn'
    ),
    gateSubtext: clampStr(
      config.gateSubtext,
      10,
      600,
      'Lưu trữ quán cá nhân ghi chép các thực thể Chí Thiên sáu cánh, biển báo bạc lỏng và những ga tàu lơ lửng ngoài rìa thực tại.'
    ),
    gateButtonLabel: clampStr(config.gateButtonLabel, 2, 60, 'Bước Vào Lưu Trữ Quán'),
    heroHeadline: clampStr(
      config.heroHeadline,
      4,
      180,
      'Dưới Sáu Đôi Cánh Cao Thế & Biển Báo Chạng Vạng'
    ),
    heroDescription: clampStr(
      config.heroDescription,
      10,
      600,
      'Không gian lưu trữ hồ sơ nhân vật đối thoại đơn thể và cõi giới mở siêu thực. Nơi tiếng ngân đường dây điện hòa cùng thánh ca của những thiên sứ canh giữ ngã tư vắng.'
    ),
    footerNote: clampStr(
      config.footerNote,
      4,
      200,
      'ĐIỆN TRỤ · CHÍ THIÊN — Bản quyền hồ sơ & thế giới thuộc Chủ Sở Hữu Lưu Trữ Quán.'
    ),
    defaultTheme:
      config.defaultTheme === 'midnight' || config.defaultTheme === 'risograph'
        ? config.defaultTheme
        : 'daylight',
    bgmPreset:
      config.bgmPreset === 'dusk-organ' || config.bgmPreset === 'rain-wire'
        ? config.bgmPreset
        : 'seraphic-chime',
    bgmVolume: Math.max(0, Math.min(100, Math.round(Number(config.bgmVolume) || 45))),
    customTags: safeTags.length > 0 ? safeTags : ['#Chí-Thiên'],
  };

  const cleanGuideDocUrl = sanitizeHttpsUrl(config.guideDocUrl);
  const cleanAiStudioUrl = sanitizeHttpsUrl(config.aiStudioUrl);
  const cleanSkyImg = sanitizeDisplayImageUrl(config.blueScreenSkyImageUrl);
  const cleanGateImg = sanitizeDisplayImageUrl(config.gateDisplayImageUrl);
  const cleanHeroImg = sanitizeDisplayImageUrl(config.heroDisplayImageUrl);
  const cleanPageBgImg = sanitizeDisplayImageUrl(config.pageBgImageUrl);

  const skyPosX = clampInt(config.blueScreenSkyPosX, 0, 100, 50);
  const skyPosY = clampInt(config.blueScreenSkyPosY, 0, 100, 50);
  const skyScale = clampInt(config.blueScreenSkyScale, 100, 250, 100);

  const gatePosX = clampInt(config.gateDisplayPosX, 0, 100, 50);
  const gatePosY = clampInt(config.gateDisplayPosY, 0, 100, 50);
  const gateScale = clampInt(config.gateDisplayScale, 100, 250, 100);

  const heroPosX = clampInt(config.heroDisplayPosX, 0, 100, 50);
  const heroPosY = clampInt(config.heroDisplayPosY, 0, 100, 50);
  const heroScale = clampInt(config.heroDisplayScale, 100, 250, 100);

  const pageBgPosX = clampInt(config.pageBgPosX, 0, 100, 50);
  const pageBgPosY = clampInt(config.pageBgPosY, 0, 100, 50);
  const pageBgScale = clampInt(config.pageBgScale, 100, 250, 100);
  const pageBgOpacity = clampInt(config.pageBgOpacity, 10, 100, 55);
  const pageBgBlur = clampInt(config.pageBgBlur, 0, 16, 0);

  const createSanitized: Record<string, unknown> = {
    ...sanitized,
    ...(cleanGuideDocUrl ? { guideDocUrl: cleanGuideDocUrl } : {}),
    ...(cleanAiStudioUrl ? { aiStudioUrl: cleanAiStudioUrl } : {}),
    ...(cleanSkyImg ? { blueScreenSkyImageUrl: cleanSkyImg } : {}),
    blueScreenSkyPosX: skyPosX,
    blueScreenSkyPosY: skyPosY,
    blueScreenSkyScale: skyScale,
    ...(cleanGateImg ? { gateDisplayImageUrl: cleanGateImg } : {}),
    gateDisplayPosX: gatePosX,
    gateDisplayPosY: gatePosY,
    gateDisplayScale: gateScale,
    ...(cleanHeroImg ? { heroDisplayImageUrl: cleanHeroImg } : {}),
    heroDisplayPosX: heroPosX,
    heroDisplayPosY: heroPosY,
    heroDisplayScale: heroScale,
    ...(cleanPageBgImg ? { pageBgImageUrl: cleanPageBgImg } : {}),
    pageBgPosX,
    pageBgPosY,
    pageBgScale,
    pageBgOpacity,
    pageBgBlur,
  };

  const updateSanitized: Record<string, unknown> = {
    ...sanitized,
    guideDocUrl: cleanGuideDocUrl ?? deleteField(),
    aiStudioUrl: cleanAiStudioUrl ?? deleteField(),
    blueScreenSkyImageUrl: cleanSkyImg ?? deleteField(),
    blueScreenSkyPosX: skyPosX,
    blueScreenSkyPosY: skyPosY,
    blueScreenSkyScale: skyScale,
    gateDisplayImageUrl: cleanGateImg ?? deleteField(),
    gateDisplayPosX: gatePosX,
    gateDisplayPosY: gatePosY,
    gateDisplayScale: gateScale,
    heroDisplayImageUrl: cleanHeroImg ?? deleteField(),
    heroDisplayPosX: heroPosX,
    heroDisplayPosY: heroPosY,
    heroDisplayScale: heroScale,
    pageBgImageUrl: cleanPageBgImg ?? deleteField(),
    pageBgPosX,
    pageBgPosY,
    pageBgScale,
    pageBgOpacity,
    pageBgBlur,
  };

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        ...updateSanitized,
        ownerId: snap.data().ownerId,
        createdAt: snap.data().createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...createSanitized,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncEntityTagUpdatesToCloud(affectedEntities: Entity[]): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user) || !user) {
    throw new Error('Chỉ Chủ Sở Hữu mới có quyền chỉnh sửa hoặc xóa nhãn phân loại.');
  }
  if (affectedEntities.length === 0) return;

  const batchPath = 'entities (tag sync batch)';
  try {
    const batch = writeBatch(db);
    let queued = 0;

    for (const ent of affectedEntities) {
      const docId = toFirestoreEntityDocId(ent.id);
      const colName = getEntityCollectionName(ent.mode, ent.visibility);
      const ref = doc(db, colName, docId);
      const snap = await getDoc(ref);
      if (!snap.exists()) continue;

      const safeTags = (ent.tags || [])
        .map((t) => String(t).trim().slice(0, 40))
        .filter((t) => t.length >= 2)
        .slice(0, 15);

      batch.update(ref, {
        tags: safeTags.length > 0 ? safeTags : ['#Chí-Thiên'],
        updatedAt: serverTimestamp(),
      });
      queued += 1;
    }

    if (queued > 0) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, batchPath);
  }
}

export async function seedInitialArchiveToCloud(
  seedEntities: Entity[],
  defaultConfig: SiteConfig
): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user) || !user) {
    throw new Error('Chỉ Chủ Sở Hữu mới có quyền khởi tạo dữ liệu gốc lên đám mây.');
  }

  const batchPath = 'entities (seed batch)';
  try {
    const batch = writeBatch(db);
    for (const ent of seedEntities.slice(0, 10)) {
      const docId = toFirestoreEntityDocId(ent.id);
      const ref = doc(db, 'entities', docId);
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        const fields = buildSanitizedEntityFields(
          ent.id,
          {
            name: ent.name,
            jpSubtitle: ent.jpSubtitle,
            mode: ent.mode,
            anomalyClass: ent.anomalyClass,
            syncRate: ent.syncRate,
            tagline: ent.tagline,
            appearance: ent.appearance,
            personality: ent.personality,
            lore: ent.lore,
            greeting: ent.greeting,
            secretThought: ent.secretThought,
            author: ent.author,
            tags: ent.tags,
            avatarUrl: ent.avatarUrl,
            videoUrl: ent.videoUrl,
            aiStudioUrl: ent.aiStudioUrl,
            guideDocUrl: ent.guideDocUrl,
            svgArtVariant: ent.svgArtVariant,
          },
          ent.coordinates
        );
        batch.set(ref, {
          ...fields,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    await saveSiteConfigToCloud(defaultConfig);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, batchPath);
  }
}

// ============================================================================
// Passerby Profile & Frequency Stabilization (Like · Save · Comment) Services
// ============================================================================

export async function signInWithGooglePasserby(): Promise<{ user: User; isOwner: boolean }> {
  return signInWithGoogleOwner();
}

export function subscribePasserbyProfile(
  user: User,
  onProfile: (profile: PasserbyProfile) => void
): () => void {
  const path = `passerbyProfiles/${user.uid}`;
  const fallbackProfile = buildDefaultPasserbyProfile(user.uid, user.displayName, user.photoURL);
  const docRef = doc(db, 'passerbyProfiles', user.uid);

  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onProfile(fallbackProfile);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      onProfile({
        uid: user.uid,
        displayName:
          typeof d.displayName === 'string' && d.displayName.trim().length >= 2
            ? d.displayName.trim().slice(0, 50)
            : fallbackProfile.displayName,
        callsign:
          typeof d.callsign === 'string' && /^@[a-zA-Z0-9_-]{1,31}$/.test(d.callsign)
            ? d.callsign
            : fallbackProfile.callsign,
        title: typeof d.title === 'string' && d.title.trim() ? d.title.trim().slice(0, 60) : undefined,
        bio: typeof d.bio === 'string' && d.bio.trim() ? d.bio.trim().slice(0, 240) : undefined,
        avatarUrl: sanitizeDisplayImageUrl(typeof d.avatarUrl === 'string' ? d.avatarUrl : undefined),
        favoriteFrequency:
          typeof d.favoriteFrequency === 'string' && d.favoriteFrequency.trim()
            ? d.favoriteFrequency.trim().slice(0, 40)
            : undefined,
        createdAt: d.createdAt ? timestampToIso(d.createdAt) : undefined,
        updatedAt: d.updatedAt ? timestampToIso(d.updatedAt) : undefined,
      });
    },
    (error) => {
      console.error('Passerby profile snapshot error:', path, error);
      onProfile(fallbackProfile);
    }
  );
}

export async function savePasserbyProfileToCloud(
  draft: PasserbyProfileDraft
): Promise<PasserbyProfile> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Vui lòng đăng nhập bằng tài khoản Google đã xác thực để lưu hồ sơ Người Sang Đường.');
  }

  const path = `passerbyProfiles/${user.uid}`;
  const docRef = doc(db, 'passerbyProfiles', user.uid);

  const safeDisplayName = clampStr(draft.displayName, 2, 50, 'Người Sang Đường');
  const safeCallsign = normalizeCallsign(draft.callsign, `passerby_${user.uid.slice(0, 4)}`);
  const safeTitle = draft.title?.trim().slice(0, 60) || '';
  const safeBio = draft.bio?.trim().slice(0, 240) || '';
  const safeFreq = draft.favoriteFrequency?.trim().slice(0, 40) || '';
  const safeAvatar = sanitizeDisplayImageUrl(draft.avatarUrl);

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        displayName: safeDisplayName,
        callsign: safeCallsign,
        title: safeTitle ? safeTitle : deleteField(),
        bio: safeBio ? safeBio : deleteField(),
        avatarUrl: safeAvatar ? safeAvatar : deleteField(),
        favoriteFrequency: safeFreq ? safeFreq : deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        uid: user.uid,
        displayName: safeDisplayName,
        callsign: safeCallsign,
        ...(safeTitle ? { title: safeTitle } : {}),
        ...(safeBio ? { bio: safeBio } : {}),
        ...(safeAvatar ? { avatarUrl: safeAvatar } : {}),
        ...(safeFreq ? { favoriteFrequency: safeFreq } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      uid: user.uid,
      displayName: safeDisplayName,
      callsign: safeCallsign,
      ...(safeTitle ? { title: safeTitle } : {}),
      ...(safeBio ? { bio: safeBio } : {}),
      ...(safeAvatar ? { avatarUrl: safeAvatar } : {}),
      ...(safeFreq ? { favoriteFrequency: safeFreq } : {}),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeSavedEntities(
  uid: string,
  onSaved: (records: SavedEntityRecord[]) => void
): () => void {
  const path = `passerbyProfiles/${uid}/savedEntities`;
  const q = query(
    collection(db, 'passerbyProfiles', uid, 'savedEntities'),
    where('userId', '==', uid),
    limit(60)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: SavedEntityRecord[] = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          userId: String(raw.userId || uid),
          entityDocId: String(raw.entityDocId || d.id),
          entityDisplayId: String(raw.entityDisplayId || `#${d.id}`),
          entityName: String(raw.entityName || 'Thực Thể'),
          createdAt: timestampToIso(raw.createdAt),
        };
      });
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onSaved(list);
    },
    (error) => {
      console.error('Saved entities snapshot error:', path, error);
      onSaved([]);
    }
  );
}

export async function toggleSaveEntityInCloud(
  entity: Entity,
  currentlySaved: boolean
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Vui lòng đăng nhập Google để lưu hồ sơ nhân vật.');
  }

  const entityDocId = toFirestoreEntityDocId(entity.id);
  const path = `passerbyProfiles/${user.uid}/savedEntities/${entityDocId}`;
  const docRef = doc(db, 'passerbyProfiles', user.uid, 'savedEntities', entityDocId);

  try {
    if (currentlySaved) {
      await deleteDoc(docRef);
      return false;
    }

    const safeDisplayId = /^#[A-Z0-9-]+$/.test(entity.id.toUpperCase())
      ? entity.id.toUpperCase().slice(0, 24)
      : `#${entityDocId.toUpperCase().slice(0, 23)}`;

    await setDoc(docRef, {
      userId: user.uid,
      entityDocId,
      entityDisplayId: safeDisplayId,
      entityName: clampStr(entity.name, 2, 120, 'Thực Thể Lưu Trữ'),
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(
      error,
      currentlySaved ? OperationType.DELETE : OperationType.CREATE,
      path
    );
  }
}

export async function fetchEntityLikeCount(
  entityDisplayId: string,
  mode?: EntityMode,
  visibility?: EntityVisibility
): Promise<number> {
  const entityDocId = toFirestoreEntityDocId(entityDisplayId);
  const colName = getEntityCollectionName(mode, visibility);
  try {
    const q = query(
      collection(db, colName, entityDocId, 'likes'),
      where('entityId', '==', entityDocId)
    );
    const snap = await getCountFromServer(q);
    return snap.data().count;
  } catch {
    return 0;
  }
}

export async function fetchEntityStabilitySummaries(
  entities: Entity[],
  uid: string | null
): Promise<Record<string, EntityStabilitySummary>> {
  const results: Record<string, EntityStabilitySummary> = {};
  if (entities.length === 0) return results;

  await Promise.all(
    entities.map(async (entity) => {
      const key = entity.id.toUpperCase();
      const entityDocId = toFirestoreEntityDocId(entity.id);
      const colName = getEntityCollectionName(entity.mode, entity.visibility);

      const [likeCount, hasLiked] = await Promise.all([
        fetchEntityLikeCount(entity.id, entity.mode, entity.visibility),
        uid
          ? getDoc(doc(db, colName, entityDocId, 'likes', uid))
              .then((snap) => snap.exists())
              .catch(() => false)
          : Promise.resolve(false),
      ]);

      results[key] = {
        likeCount: hasLiked ? Math.max(1, likeCount) : likeCount,
        hasLiked,
      };
    })
  );

  return results;
}

export function subscribeEntityEngagement(
  entityDisplayId: string,
  uid: string | null,
  callbacks: {
    onLikeCount: (count: number) => void;
    onUserLiked: (liked: boolean) => void;
    onComments: (comments: EntityComment[]) => void;
  },
  mode?: EntityMode,
  visibility?: EntityVisibility
): () => void {
  const entityDocId = toFirestoreEntityDocId(entityDisplayId);
  const colName = getEntityCollectionName(mode, visibility);
  let active = true;

  void fetchEntityLikeCount(entityDisplayId, mode, visibility).then((cnt) => {
    if (active) callbacks.onLikeCount(cnt);
  });

  let unsubUserLike = () => {};
  if (uid) {
    const likeRef = doc(db, colName, entityDocId, 'likes', uid);
    unsubUserLike = onSnapshot(
      likeRef,
      (snap) => {
        if (active) callbacks.onUserLiked(snap.exists());
      },
      (error) => {
        console.error('Entity like snapshot error:', `${colName}/${entityDocId}/likes/${uid}`, error);
        if (active) callbacks.onUserLiked(false);
      }
    );
  } else {
    callbacks.onUserLiked(false);
  }

  const commentsQuery = query(
    collection(db, colName, entityDocId, 'comments'),
    where('entityId', '==', entityDocId),
    limit(60)
  );
  const unsubComments = onSnapshot(
    commentsQuery,
    (snapshot) => {
      if (!active) return;
      const list: EntityComment[] = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          entityId: String(raw.entityId || entityDocId),
          userId: String(raw.userId || ''),
          authorName: String(raw.authorName || 'Người Sang Đường'),
          authorCallsign:
            typeof raw.authorCallsign === 'string' ? raw.authorCallsign : undefined,
          authorTitle: typeof raw.authorTitle === 'string' ? raw.authorTitle : undefined,
          authorAvatarUrl: sanitizeDisplayImageUrl(
            typeof raw.authorAvatarUrl === 'string' ? raw.authorAvatarUrl : undefined
          ),
          isOwnerAuthor: raw.isOwnerAuthor === true,
          content: String(raw.content || ''),
          createdAt: timestampToIso(raw.createdAt),
          updatedAt: raw.updatedAt ? timestampToIso(raw.updatedAt) : undefined,
        };
      });
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onComments(list);
    },
    (error) => {
      console.error('Entity comments snapshot error:', `${colName}/${entityDocId}/comments`, error);
      if (active) callbacks.onComments([]);
    }
  );

  return () => {
    active = false;
    unsubUserLike();
    unsubComments();
  };
}

export async function toggleEntityLikeInCloud(
  entityDisplayId: string,
  currentlyLiked: boolean,
  mode?: EntityMode,
  visibility?: EntityVisibility
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Vui lòng đăng nhập Google để bấm thích (cộng hưởng) nhân vật.');
  }

  const entityDocId = toFirestoreEntityDocId(entityDisplayId);
  const colName = getEntityCollectionName(mode, visibility);
  const path = `${colName}/${entityDocId}/likes/${user.uid}`;
  const docRef = doc(db, colName, entityDocId, 'likes', user.uid);

  try {
    if (currentlyLiked) {
      await deleteDoc(docRef);
      return false;
    }
    await setDoc(docRef, {
      entityId: entityDocId,
      userId: user.uid,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(
      error,
      currentlyLiked ? OperationType.DELETE : OperationType.CREATE,
      path
    );
  }
}

export async function addEntityCommentToCloud(
  entityDisplayId: string,
  rawContent: string,
  profile: PasserbyProfile,
  isOwner: boolean,
  mode?: EntityMode,
  visibility?: EntityVisibility
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Vui lòng đăng nhập Google để gửi bình luận vào hồ sơ nhân vật.');
  }

  const check = validateCommentContent(rawContent);
  if (!check.valid) {
    throw new Error(check.error || 'Nội dung bình luận không hợp lệ.');
  }

  const entityDocId = toFirestoreEntityDocId(entityDisplayId);
  const colName = getEntityCollectionName(mode, visibility);
  const commentId = `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `${colName}/${entityDocId}/comments/${commentId}`;
  const docRef = doc(db, colName, entityDocId, 'comments', commentId);

  const safeAuthorName = clampStr(profile.displayName, 2, 50, 'Người Sang Đường');
  const safeCallsign = normalizeCallsign(profile.callsign, `passerby_${user.uid.slice(0, 4)}`);
  const safeTitle = profile.title?.trim().slice(0, 60) || '';
  const safeAvatar = sanitizeDisplayImageUrl(profile.avatarUrl);

  try {
    await setDoc(docRef, {
      entityId: entityDocId,
      userId: user.uid,
      authorName: safeAuthorName,
      authorCallsign: safeCallsign,
      ...(safeTitle ? { authorTitle: safeTitle } : {}),
      ...(safeAvatar ? { authorAvatarUrl: safeAvatar } : {}),
      isOwnerAuthor: Boolean(isOwner && isVerifiedOwnerUser(user)),
      content: check.trimmed,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteEntityCommentFromCloud(
  entityDisplayId: string,
  commentId: string,
  mode?: EntityMode,
  visibility?: EntityVisibility
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Vui lòng đăng nhập để xóa bình luận.');
  }

  const entityDocId = toFirestoreEntityDocId(entityDisplayId);
  const colName = getEntityCollectionName(mode, visibility);
  const path = `${colName}/${entityDocId}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, colName, entityDocId, 'comments', commentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Age Verification & Owner Inbox Services (/ageVerifications/{userId})
// ============================================================================

function parseAgeVerificationDoc(
  raw: Record<string, unknown>,
  fallbackUid: string
): AgeVerificationRequest {
  const status =
    raw.status === 'approved' || raw.status === 'rejected' ? raw.status : 'pending';
  const proofUrl =
    typeof raw.proofImageUrl === 'string' && isValidProofImageDataUrl(raw.proofImageUrl)
      ? raw.proofImageUrl
      : undefined;
  return {
    userId: typeof raw.userId === 'string' && raw.userId ? raw.userId : fallbackUid,
    requesterName:
      typeof raw.requesterName === 'string' && raw.requesterName.trim()
        ? raw.requesterName.trim().slice(0, 50)
        : 'Người Sang Đường',
    requesterCallsign:
      typeof raw.requesterCallsign === 'string' &&
      /^@[a-zA-Z0-9_-]{1,31}$/.test(raw.requesterCallsign)
        ? raw.requesterCallsign
        : '@passerby',
    declaredBirthYear:
      typeof raw.declaredBirthYear === 'number' &&
      Number.isInteger(raw.declaredBirthYear) &&
      raw.declaredBirthYear >= 1920 &&
      raw.declaredBirthYear <= 2015
        ? raw.declaredBirthYear
        : undefined,
    note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim().slice(0, 300) : undefined,
    proofImageUrl: proofUrl,
    status,
    ownerReply:
      typeof raw.ownerReply === 'string' && raw.ownerReply.trim()
        ? raw.ownerReply.trim().slice(0, 300)
        : undefined,
    reviewedBy: typeof raw.reviewedBy === 'string' ? raw.reviewedBy : undefined,
    reviewedAt: raw.reviewedAt ? timestampToIso(raw.reviewedAt) : undefined,
    submittedAt: timestampToIso(raw.submittedAt),
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export function subscribeUserAgeVerification(
  uid: string,
  onRecord: (record: AgeVerificationRequest | null) => void
): () => void {
  const path = `ageVerifications/${uid}`;
  const docRef = doc(db, 'ageVerifications', uid);

  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onRecord(null);
        return;
      }
      onRecord(parseAgeVerificationDoc(snap.data() as Record<string, unknown>, uid));
    },
    (error) => {
      console.error('Age verification snapshot error:', path, error);
      onRecord(null);
    }
  );
}

export async function submitAgeVerificationProof(
  draft: AgeVerificationSubmissionDraft
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Vui lòng đăng nhập bằng tài khoản Google để gửi minh chứng xác minh độ tuổi.');
  }

  const check = validateAgeVerificationDraft(draft);
  if (!check.valid) {
    const firstError = Object.values(check.errors)[0] || 'Dữ liệu minh chứng không hợp lệ.';
    throw new Error(firstError);
  }

  const path = `ageVerifications/${user.uid}`;
  const docRef = doc(db, 'ageVerifications', user.uid);
  const safeName = clampStr(draft.requesterName, 2, 50, 'Người Sang Đường');
  const safeCallsign = normalizeCallsign(
    draft.requesterCallsign,
    `passerby_${user.uid.slice(0, 4)}`
  );
  const safeNote = draft.note?.trim().slice(0, 300) || '';
  const safeProof = draft.proofImageUrl.trim();

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      if (snap.data().status === 'approved') {
        throw new Error('Tài khoản của bạn đã được Chủ Quán duyệt xác minh độ tuổi.');
      }
      await updateDoc(docRef, {
        requesterName: safeName,
        requesterCallsign: safeCallsign,
        declaredBirthYear: check.parsedBirthYear ?? deleteField(),
        note: safeNote ? safeNote : deleteField(),
        proofImageUrl: safeProof,
        status: 'pending',
        ownerReply: deleteField(),
        reviewedBy: deleteField(),
        reviewedAt: deleteField(),
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        userId: user.uid,
        requesterName: safeName,
        requesterCallsign: safeCallsign,
        ...(check.parsedBirthYear !== undefined
          ? { declaredBirthYear: check.parsedBirthYear }
          : {}),
        ...(safeNote ? { note: safeNote } : {}),
        proofImageUrl: safeProof,
        status: 'pending',
        submittedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function withdrawAgeVerificationRequest(): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Vui lòng đăng nhập để thu hồi yêu cầu xác minh.');
  }
  const path = `ageVerifications/${user.uid}`;
  try {
    await deleteDoc(doc(db, 'ageVerifications', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeOwnerAgeVerifications(
  onList: (items: AgeVerificationRequest[]) => void
): () => void {
  const colPath = 'ageVerifications';
  const q = query(
    collection(db, colPath),
    limit(60)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) =>
        parseAgeVerificationDoc(d.data() as Record<string, unknown>, d.id)
      );
      const rank: Record<AgeVerificationRequest['status'], number> = {
        pending: 0,
        rejected: 1,
        approved: 2,
      };
      items.sort((a, b) => {
        if (rank[a.status] !== rank[b.status]) {
          return rank[a.status] - rank[b.status];
        }
        return b.submittedAt.localeCompare(a.submittedAt);
      });
      onList(items);
    },
    (error) => {
      console.error('Owner age verification inbox snapshot error:', colPath, error);
      onList([]);
    }
  );
}

export async function reviewAgeVerificationInCloud(
  targetUserId: string,
  decision: 'approved' | 'rejected' | 'pending',
  ownerReply?: string
): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user) || !user) {
    throw new Error('Chỉ Chủ Quán mới có quyền duyệt hoặc thu hồi xác minh độ tuổi.');
  }

  const path = `ageVerifications/${targetUserId}`;
  const docRef = doc(db, 'ageVerifications', targetUserId);
  const cleanReply = ownerReply?.trim().slice(0, 300) || '';

  try {
    await updateDoc(docRef, {
      status: decision,
      ownerReply: cleanReply ? cleanReply : deleteField(),
      reviewedBy: user.uid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function redactAgeVerificationProofInCloud(
  targetUserId: string
): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user) || !user) {
    throw new Error('Chỉ Chủ Quán mới có quyền xóa ảnh minh chứng.');
  }

  const path = `ageVerifications/${targetUserId}`;
  const docRef = doc(db, 'ageVerifications', targetUserId);

  try {
    await updateDoc(docRef, {
      proofImageUrl: deleteField(),
      reviewedBy: user.uid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAgeVerificationInCloud(
  targetUserId: string
): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user) || !user) {
    throw new Error('Chỉ Chủ Quán mới có quyền xóa thư xác minh.');
  }

  const path = `ageVerifications/${targetUserId}`;
  try {
    await deleteDoc(doc(db, 'ageVerifications', targetUserId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Dreamweaver Role Management Services (/dreamweavers/{emailId})
// ============================================================================

function parseDreamweaverGrantDoc(
  raw: Record<string, unknown>,
  fallbackEmail: string
): DreamweaverGrant {
  return {
    email:
      typeof raw.email === 'string' && raw.email.trim()
        ? normalizeDreamweaverEmail(raw.email)
        : normalizeDreamweaverEmail(fallbackEmail),
    active: raw.active === true,
    displayName:
      typeof raw.displayName === 'string' && raw.displayName.trim()
        ? raw.displayName.trim().slice(0, 60)
        : undefined,
    note:
      typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim().slice(0, 200) : undefined,
    grantedBy: typeof raw.grantedBy === 'string' ? raw.grantedBy : '',
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export function subscribeUserDreamweaverStatus(
  user: User,
  onIsDreamweaver: (active: boolean) => void
): () => void {
  if (!user.emailVerified || !user.email) {
    onIsDreamweaver(false);
    return () => {};
  }

  const normalizedEmail = normalizeDreamweaverEmail(user.email);
  if (!DREAMWEAVER_EMAIL_REGEX.test(normalizedEmail)) {
    onIsDreamweaver(false);
    return () => {};
  }

  const path = `dreamweavers/${normalizedEmail}`;
  const docRef = doc(db, 'dreamweavers', normalizedEmail);

  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onIsDreamweaver(false);
        return;
      }
      onIsDreamweaver(snap.data().active === true);
    },
    (error) => {
      console.error('Dreamweaver status snapshot error:', path, error);
      onIsDreamweaver(false);
    }
  );
}

export function subscribeOwnerDreamweavers(
  onGrants: (grants: DreamweaverGrant[]) => void
): () => void {
  const colPath = 'dreamweavers';
  const q = query(collection(db, colPath), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        parseDreamweaverGrantDoc(d.data() as Record<string, unknown>, d.id)
      );
      list.sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
      onGrants(list);
    },
    (error) => {
      console.error('Owner dreamweavers snapshot error:', colPath, error);
      onGrants([]);
    }
  );
}

export async function grantDreamweaverRoleInCloud(input: {
  email: string;
  displayName?: string;
  note?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user) || !user) {
    throw new Error('Chỉ Chủ Quán mới có quyền cấp vai trò Kẻ Dệt Mộng.');
  }

  const check = validateDreamweaverGrantInput(input);
  if (!check.valid) {
    const firstErr = Object.values(check.errors)[0] || 'Thông tin tài khoản không hợp lệ.';
    throw new Error(firstErr);
  }

  const emailKey = check.normalizedEmail;
  const path = `dreamweavers/${emailKey}`;
  const docRef = doc(db, 'dreamweavers', emailKey);
  const safeDisplayName = input.displayName?.trim().slice(0, 60) || '';
  const safeNote = input.note?.trim().slice(0, 200) || '';

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        active: true,
        displayName: safeDisplayName ? safeDisplayName : deleteField(),
        note: safeNote ? safeNote : deleteField(),
        grantedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        email: emailKey,
        active: true,
        ...(safeDisplayName ? { displayName: safeDisplayName } : {}),
        ...(safeNote ? { note: safeNote } : {}),
        grantedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleDreamweaverActiveInCloud(
  email: string,
  active: boolean
): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user) || !user) {
    throw new Error('Chỉ Chủ Quán mới có quyền thay đổi trạng thái Kẻ Dệt Mộng.');
  }

  const emailKey = normalizeDreamweaverEmail(email);
  const path = `dreamweavers/${emailKey}`;
  try {
    await updateDoc(doc(db, 'dreamweavers', emailKey), {
      active: Boolean(active),
      grantedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeDreamweaverRoleInCloud(email: string): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user) || !user) {
    throw new Error('Chỉ Chủ Quán mới có quyền thu hồi vai trò Kẻ Dệt Mộng.');
  }

  const emailKey = normalizeDreamweaverEmail(email);
  const path = `dreamweavers/${emailKey}`;
  try {
    await deleteDoc(doc(db, 'dreamweavers', emailKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Dreamweaver Access Request Services (/dreamweaverRequests/{userId})
// ============================================================================

function parseDreamweaverRequestDoc(
  raw: Record<string, unknown>,
  fallbackUserId: string
): DreamweaverAccessRequest {
  const rawStatus = raw.status;
  const status: DreamweaverAccessRequest['status'] =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';

  return {
    userId: typeof raw.userId === 'string' && raw.userId.trim() ? raw.userId : fallbackUserId,
    requesterEmail:
      typeof raw.requesterEmail === 'string'
        ? normalizeDreamweaverEmail(raw.requesterEmail)
        : '',
    requesterName:
      typeof raw.requesterName === 'string' && raw.requesterName.trim()
        ? raw.requesterName.trim().slice(0, 50)
        : 'Người Sang Đường',
    requesterCallsign:
      typeof raw.requesterCallsign === 'string' && raw.requesterCallsign.trim()
        ? raw.requesterCallsign.trim().slice(0, 32)
        : '@passerby',
    reason: typeof raw.reason === 'string' ? raw.reason.trim().slice(0, 400) : '',
    status,
    ownerReply:
      typeof raw.ownerReply === 'string' && raw.ownerReply.trim()
        ? raw.ownerReply.trim().slice(0, 300)
        : undefined,
    reviewedBy: typeof raw.reviewedBy === 'string' ? raw.reviewedBy : undefined,
    reviewedAt: raw.reviewedAt ? timestampToIso(raw.reviewedAt) : undefined,
    submittedAt: timestampToIso(raw.submittedAt),
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export function subscribeUserDreamweaverRequest(
  uid: string,
  onRequest: (request: DreamweaverAccessRequest | null) => void
): () => void {
  if (!uid) {
    onRequest(null);
    return () => {};
  }

  const path = `dreamweaverRequests/${uid}`;
  const docRef = doc(db, 'dreamweaverRequests', uid);

  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onRequest(null);
        return;
      }
      onRequest(parseDreamweaverRequestDoc(snap.data() as Record<string, unknown>, uid));
    },
    (error) => {
      console.error('Dreamweaver request snapshot error:', path, error);
      onRequest(null);
    }
  );
}

export function subscribeOwnerDreamweaverRequests(
  onRequests: (requests: DreamweaverAccessRequest[]) => void
): () => void {
  const colPath = 'dreamweaverRequests';
  const q = query(collection(db, colPath), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        parseDreamweaverRequestDoc(d.data() as Record<string, unknown>, d.id)
      );
      list.sort((a, b) => {
        const rank = (s: DreamweaverAccessRequest['status']) =>
          s === 'pending' ? 0 : s === 'rejected' ? 1 : 2;
        const diff = rank(a.status) - rank(b.status);
        if (diff !== 0) return diff;
        return b.submittedAt.localeCompare(a.submittedAt);
      });
      onRequests(list);
    },
    (error) => {
      console.error('Owner dreamweaver requests snapshot error:', colPath, error);
      onRequests([]);
    }
  );
}

export async function submitDreamweaverAccessRequest(
  draft: Omit<DreamweaverRequestSubmissionDraft, 'requesterEmail'>
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !user.email) {
    throw new Error('Vui lòng đăng nhập tài khoản Google đã xác thực để gửi yêu cầu.');
  }

  const normalizedEmail = normalizeDreamweaverEmail(user.email);
  const normalizedCallsign = normalizeCallsign(draft.requesterCallsign || '@passerby');
  const trimmedName = (draft.requesterName || '').trim().slice(0, 50);
  const trimmedReason = (draft.reason || '').trim().slice(0, 400);

  const check = validateDreamweaverRequestDraft({
    requesterEmail: normalizedEmail,
    requesterName: trimmedName,
    requesterCallsign: normalizedCallsign,
    reason: trimmedReason,
  });

  if (!check.valid) {
    const firstErr = Object.values(check.errors)[0] || 'Thông tin yêu cầu không hợp lệ.';
    throw new Error(firstErr);
  }

  const path = `dreamweaverRequests/${user.uid}`;
  const docRef = doc(db, 'dreamweaverRequests', user.uid);

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        requesterEmail: normalizedEmail,
        requesterName: trimmedName,
        requesterCallsign: normalizedCallsign,
        reason: trimmedReason,
        status: 'pending',
        ownerReply: deleteField(),
        reviewedBy: deleteField(),
        reviewedAt: deleteField(),
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        userId: user.uid,
        requesterEmail: normalizedEmail,
        requesterName: trimmedName,
        requesterCallsign: normalizedCallsign,
        reason: trimmedReason,
        status: 'pending',
        submittedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function withdrawDreamweaverAccessRequest(): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Vui lòng đăng nhập tài khoản Google để thu hồi yêu cầu.');
  }

  const path = `dreamweaverRequests/${user.uid}`;
  try {
    await deleteDoc(doc(db, 'dreamweaverRequests', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reviewDreamweaverRequestInCloud(
  request: DreamweaverAccessRequest,
  decision: 'approved' | 'rejected',
  ownerReply?: string
): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user) || !user) {
    throw new Error('Chỉ Chủ Quán mới có quyền xét duyệt yêu cầu Kẻ Dệt Mộng.');
  }

  const safeReply = ownerReply?.trim().slice(0, 300) || '';
  const reqRef = doc(db, 'dreamweaverRequests', request.userId);
  const path = `dreamweaverRequests/${request.userId}`;

  try {
    const batch = writeBatch(db);
    batch.update(reqRef, {
      status: decision,
      ownerReply: safeReply ? safeReply : deleteField(),
      reviewedBy: user.uid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (decision === 'approved') {
      const emailKey = normalizeDreamweaverEmail(request.requesterEmail);
      if (DREAMWEAVER_EMAIL_REGEX.test(emailKey)) {
        const grantRef = doc(db, 'dreamweavers', emailKey);
        const grantSnap = await getDoc(grantRef);
        const safeDisplayName = request.requesterName.trim().slice(0, 60);
        const autoNote = (
          safeReply || `Duyệt từ yêu cầu (${request.requesterCallsign})`
        ).slice(0, 200);

        if (grantSnap.exists()) {
          batch.update(grantRef, {
            active: true,
            ...(safeDisplayName ? { displayName: safeDisplayName } : {}),
            note: autoNote,
            grantedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(grantRef, {
            email: emailKey,
            active: true,
            ...(safeDisplayName ? { displayName: safeDisplayName } : {}),
            note: autoNote,
            grantedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDreamweaverRequestInCloud(targetUserId: string): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerUser(user) || !user) {
    throw new Error('Chỉ Chủ Quán mới có quyền xóa yêu cầu Kẻ Dệt Mộng.');
  }

  const path = `dreamweaverRequests/${targetUserId}`;
  try {
    await deleteDoc(doc(db, 'dreamweaverRequests', targetUserId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

