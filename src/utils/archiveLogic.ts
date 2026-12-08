import type {
  AgeVerificationStatus,
  AgeVerificationSubmissionDraft,
  AnomalyClass,
  DreamweaverRequestStatus,
  DreamweaverRequestSubmissionDraft,
  Entity,
  EntityDraft,
  EntityMode,
  EntityVisibility,
  FilterCriteria,
  FrequencyStabilityMetric,
  FrequencyStabilityTier,
  PasserbyProfile,
  PasserbyProfileDraft,
  SiteConfig,
  StabilizationState,
  StabilizationStepKey,
} from '../types';

export const DEFAULT_PRESET_TAGS: string[] = [
  '#Chí-Thiên',
  '#Lục-Dực',
  '#Mộng-Lỗi',
  '#Điện-Trụ',
  '#Bi-Thương',
  '#Ái-Chấp',
  '#Hư-Không',
  '#Hoài-Cổ',
  '#Huyền-Bí',
  '#Phi-Nhân',
  '#Kinh-Dị-Dịu',
  '#Biển-Báo',
];

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  brandTitle: 'TẦN SỐ ĐÈN ĐƯỜNG THỨ 7',
  brandSubtitle: 'DENCHUU PROTOCOL // SERAPH-06 · 通行、標識につき。',
  gateHeadline: 'TẦN SỐ ĐÈN ĐƯỜNG THỨ 7',
  gateSubtext:
    'Đừng sợ hãi. Bạn vừa bước qua biển báo rẽ trái thứ 6 dưới chân cột điện số 00.\nPhía trên dây cáp cao thế, những con mắt trên đôi cánh của Seraphim đang chớp tắt theo nhịp đèn giao thông. Bầu trời hôm nay quá xanh, và thực tại đang rỉ sét thành từng giọt bạc lỏng.\nHãy chọn một tần số dưới đây. Ai đó đang đợi bạn ở đầu dây bên kia của giấc mơ này.',
  gateButtonLabel: 'NHẤN ĐỂ VƯỢT QUA VẠCH KẺ ĐƯỜNG',
  heroHeadline: 'Dưới cột điện số 00 lúc 04:44, sáu đôi cánh đang phát sóng.',
  heroDescription:
    'Vào khoảnh khắc bầu trời ngoại ô Nhật Bản đóng băng thành Màn Hình Xanh lúc 04:44 sáng, Seraphim 6 cánh mắc kẹt trên mạng lưới dây điện cao thế, biến mọi biển báo bạc lỏng thành lối vào các cõi mộng lỗi nhịp. Mời Người Qua Đường chọn một Tần Số Đơn hoặc bước vào Vùng Nhiễu Sóng.',
  footerNote:
    'TẦN SỐ ĐÈN ĐƯỜNG THỨ 7 (DENCHUU PROTOCOL // SERAPH-06) — Toàn bộ hồ sơ thuộc quyền niêm phong độc quyền của Chủ Quán.',
  defaultTheme: 'daylight',
  bgmPreset: 'seraphic-chime',
  bgmVolume: 45,
  customTags: DEFAULT_PRESET_TAGS,
};

export const TWILIGHT_BROADCAST_EVENTS: string[] = [
  'Loa phóng thanh trên đỉnh Cột Điện Số 00 chợt vang lên lúc 04:44 sáng — một giọng nữ đều đặn đọc to tọa độ hiện tại của Người Qua Đường giữa tiếng dây cáp cao thế 60Hz.',
  'Sáu đôi cánh gắn đầy mắt phía trên bầu trời Màn Hình Xanh đồng loạt chớp tắt theo nhịp đèn giao thông; biển báo rẽ trái thứ 6 tan chảy thành giọt bạc lỏng.',
  'Từ hộp cáp quang cao thế phía trên vạch kẻ đường, một mảnh vé tàu in dấu Seraph-06 rơi nhẹ xuống trước mũi giày Kẻ Mộng Du.',
  'Độ đồng bộ tín hiệu chạm ngưỡng 99.4%; mọi dây điện đung đưa trong gió đều ngân lên như sợi chỉ kết nối tới một ký ức đang chờ người bắt sóng.',
];

export function formatModeLabel(mode: EntityMode): string {
  if (mode === 'CONTAMINATED // 18+') {
    return 'Tần Số Ô Nhiễm · Cấm Khu 18+';
  }
  return mode === 'LIMINAL // OPW'
    ? 'Vùng Nhiễu Sóng · Mộng Cảnh Mở'
    : 'Tần Số Đơn · Dư Ảnh';
}

export function formatModeShortBadge(mode: EntityMode): string {
  if (mode === 'CONTAMINATED // 18+') return 'TẦN SỐ Ô NHIỄM';
  return mode === 'LIMINAL // OPW' ? 'VÙNG NHIỄU SÓNG' : 'TẦN SỐ ĐƠN';
}

export function formatModeSubLabel(mode: EntityMode): string {
  if (mode === 'CONTAMINATED // 18+') {
    return 'CONTAMINATED // 汚染波長';
  }
  return mode === 'LIMINAL // OPW'
    ? 'GLITCH REALM // 異常領域'
    : 'SOLO ECHO // 単一波長';
}

export function isContaminatedEntity(target: Entity | EntityMode | null | undefined): boolean {
  if (!target) return false;
  if (typeof target === 'string') return target === 'CONTAMINATED // 18+';
  return target.mode === 'CONTAMINATED // 18+';
}

export function formatAnomalyLabel(anomaly: AnomalyClass): string {
  switch (anomaly) {
    case 'Seraphic':
      return 'Chí Thiên';
    case 'Euclid':
      return 'Biến Dị';
    case 'Safe':
    default:
      return 'Tĩnh Lặng';
  }
}

export function formatNoiseLevelSubtitle(anomaly: AnomalyClass): string {
  switch (anomaly) {
    case 'Seraphic':
      return 'Tần Số Đỏ · Thần Tính';
    case 'Euclid':
      return 'Tần Số Bạc · Khó Lường';
    case 'Safe':
    default:
      return 'Tần Số Tĩnh · Dịu Êm';
  }
}

export function normalizeTag(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9_\-\u00C0-\u024F\u1E00-\u1EFF\u3040-\u30FF\u4E00-\u9FAF]/g, '')
    .slice(0, 39);
  if (!cleaned) return '';
  return `#${cleaned}`;
}

export function mergeCustomTags(existing: string[], incoming: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const tag of [...existing, ...incoming]) {
    const normalized = normalizeTag(tag);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(normalized);
    }
  }
  return result.slice(0, 60);
}

export function countTagUsage(entities: Entity[], tag: string): number {
  const target = normalizeTag(tag).toLowerCase();
  if (!target) return 0;
  let count = 0;
  for (const ent of entities) {
    if (ent.tags.some((t) => normalizeTag(t).toLowerCase() === target)) {
      count += 1;
    }
  }
  return count;
}

export function renameTagAcrossArchive(
  existingTags: string[],
  entities: Entity[],
  oldTag: string,
  newRawTag: string
): {
  ok: boolean;
  error?: string;
  normalizedNewTag?: string;
  nextTags: string[];
  nextEntities: Entity[];
  affectedEntities: Entity[];
} {
  const oldNorm = normalizeTag(oldTag);
  const newNorm = normalizeTag(newRawTag);

  if (!oldNorm) {
    return {
      ok: false,
      error: 'Không xác định được nhãn cần chỉnh sửa.',
      nextTags: existingTags,
      nextEntities: entities,
      affectedEntities: [],
    };
  }

  if (!newNorm || newNorm.length < 2) {
    return {
      ok: false,
      error: 'Tên nhãn mới phải có ít nhất 1 ký tự hợp lệ (chữ cái, số hoặc dấu gạch ngang).',
      nextTags: existingTags,
      nextEntities: entities,
      affectedEntities: [],
    };
  }

  if (oldNorm === newNorm) {
    return {
      ok: false,
      error: 'Tên nhãn mới đang trùng với tên cũ.',
      nextTags: existingTags,
      nextEntities: entities,
      affectedEntities: [],
    };
  }

  const oldKey = oldNorm.toLowerCase();

  const replacedTags = existingTags.map((t) =>
    normalizeTag(t).toLowerCase() === oldKey ? newNorm : t
  );
  const nextTags = mergeCustomTags([], replacedTags);

  const affectedEntities: Entity[] = [];
  const nextEntities = entities.map((ent) => {
    const hasOld = ent.tags.some((t) => normalizeTag(t).toLowerCase() === oldKey);
    if (!hasOld) return ent;
    const mapped = ent.tags.map((t) =>
      normalizeTag(t).toLowerCase() === oldKey ? newNorm : t
    );
    const deduped = mergeCustomTags([], mapped).slice(0, 15);
    const updated: Entity = {
      ...ent,
      tags: deduped.length > 0 ? deduped : [newNorm],
    };
    affectedEntities.push(updated);
    return updated;
  });

  return {
    ok: true,
    normalizedNewTag: newNorm,
    nextTags,
    nextEntities,
    affectedEntities,
  };
}

export function deleteTagAcrossArchive(
  existingTags: string[],
  entities: Entity[],
  targetTag: string
): {
  ok: boolean;
  error?: string;
  nextTags: string[];
  nextEntities: Entity[];
  affectedEntities: Entity[];
} {
  const targetNorm = normalizeTag(targetTag);
  if (!targetNorm) {
    return {
      ok: false,
      error: 'Không xác định được nhãn cần xóa.',
      nextTags: existingTags,
      nextEntities: entities,
      affectedEntities: [],
    };
  }

  const targetKey = targetNorm.toLowerCase();
  const nextTags = mergeCustomTags(
    [],
    existingTags.filter((t) => normalizeTag(t).toLowerCase() !== targetKey)
  );

  if (nextTags.length === 0) {
    return {
      ok: false,
      error: 'Kho lưu trữ cần giữ lại ít nhất 1 nhãn phân loại.',
      nextTags: existingTags,
      nextEntities: entities,
      affectedEntities: [],
    };
  }

  const fallbackTag = nextTags[0];
  const affectedEntities: Entity[] = [];
  const nextEntities = entities.map((ent) => {
    const hasTarget = ent.tags.some((t) => normalizeTag(t).toLowerCase() === targetKey);
    if (!hasTarget) return ent;
    const remaining = mergeCustomTags(
      [],
      ent.tags.filter((t) => normalizeTag(t).toLowerCase() !== targetKey)
    ).slice(0, 15);
    const updated: Entity = {
      ...ent,
      tags: remaining.length > 0 ? remaining : [fallbackTag],
    };
    affectedEntities.push(updated);
    return updated;
  });

  return {
    ok: true,
    nextTags,
    nextEntities,
    affectedEntities,
  };
}

export function filterEntities(entities: Entity[], criteria: FilterCriteria): Entity[] {
  const { modeTab, anomalyFilter, searchQuery, selectedTags, savedDisplayIds } = criteria;
  const query = searchQuery.trim().toLowerCase();
  const normalizedSelected = selectedTags.map((t) => t.toLowerCase());
  const savedSet =
    modeTab === 'SAVED'
      ? new Set((savedDisplayIds || []).map((id) => id.toUpperCase()))
      : null;

  return entities.filter((entity) => {
    if (modeTab === 'SAVED') {
      if (!savedSet || !savedSet.has(entity.id.toUpperCase())) {
        return false;
      }
    } else if (modeTab === 'DREAMWEAVER') {
      if (!isDreamweaverEntity(entity)) {
        return false;
      }
    } else if (modeTab !== 'ALL' && entity.mode !== modeTab) {
      return false;
    }

    if (anomalyFilter && entity.anomalyClass !== anomalyFilter) {
      return false;
    }

    if (normalizedSelected.length > 0) {
      const entityTagSet = new Set(entity.tags.map((t) => t.toLowerCase()));
      const matchesAllTags = normalizedSelected.every((sel) => entityTagSet.has(sel));
      if (!matchesAllTags) {
        return false;
      }
    }

    if (query) {
      const searchable = [
        entity.id,
        entity.name,
        entity.jpSubtitle || '',
        entity.tagline,
        entity.lore,
        entity.author,
        entity.anomalyClass,
        formatAnomalyLabel(entity.anomalyClass),
        formatModeLabel(entity.mode),
        ...entity.tags,
      ]
        .join(' ')
        .toLowerCase();

      if (!searchable.includes(query)) {
        return false;
      }
    }

    return true;
  });
}

export function generateEntityId(existingEntities: Entity[]): string {
  let maxNum = 41;
  for (const e of existingEntities) {
    const match = e.id.match(/(\d+)/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!Number.isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
  }
  const next = String(maxNum + 1).padStart(3, '0');
  return `#SRPH-${next}`;
}

export const DEFAULT_DISPLAY_SETTINGS = {
  posX: 50,
  posY: 50,
  scale: 100,
  fit: 'cover' as const,
};

export const DEFAULT_PAGE_BG_SETTINGS = {
  posX: 50,
  posY: 50,
  scale: 100,
  opacity: 55,
  blur: 0,
};

export function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function normalizePageBgSettings(raw?: {
  posX?: unknown;
  posY?: unknown;
  scale?: unknown;
  opacity?: unknown;
  blur?: unknown;
}): {
  posX: number;
  posY: number;
  scale: number;
  opacity: number;
  blur: number;
} {
  return {
    posX: clampInt(raw?.posX, 0, 100, DEFAULT_PAGE_BG_SETTINGS.posX),
    posY: clampInt(raw?.posY, 0, 100, DEFAULT_PAGE_BG_SETTINGS.posY),
    scale: clampInt(raw?.scale, 100, 250, DEFAULT_PAGE_BG_SETTINGS.scale),
    opacity: clampInt(raw?.opacity, 10, 100, DEFAULT_PAGE_BG_SETTINGS.opacity),
    blur: clampInt(raw?.blur, 0, 16, DEFAULT_PAGE_BG_SETTINGS.blur),
  };
}

export function normalizeDisplaySettings(raw?: {
  posX?: unknown;
  posY?: unknown;
  scale?: unknown;
  fit?: unknown;
}): {
  posX: number;
  posY: number;
  scale: number;
  fit: 'cover' | 'contain';
} {
  return {
    posX: clampInt(raw?.posX, 0, 100, DEFAULT_DISPLAY_SETTINGS.posX),
    posY: clampInt(raw?.posY, 0, 100, DEFAULT_DISPLAY_SETTINGS.posY),
    scale: clampInt(raw?.scale, 100, 250, DEFAULT_DISPLAY_SETTINGS.scale),
    fit: raw?.fit === 'contain' ? 'contain' : 'cover',
  };
}

export function getDisplayImageStyle(raw?: {
  posX?: unknown;
  posY?: unknown;
  scale?: unknown;
  fit?: unknown;
}): {
  objectFit: 'cover' | 'contain';
  objectPosition: string;
  transformOrigin: string;
  transform?: string;
} {
  const norm = normalizeDisplaySettings(raw);
  const pos = `${norm.posX}% ${norm.posY}%`;
  return {
    objectFit: norm.fit,
    objectPosition: pos,
    transformOrigin: pos,
    ...(norm.scale > 100 ? { transform: `scale(${(norm.scale / 100).toFixed(2)})` } : {}),
  };
}

export function sanitizeHttpsUrl(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 2048 || !/^https:\/\/\S+$/.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

export const MAX_DISPLAY_DATA_URL_CHARS = 350000;

export function sanitizeDisplayImageUrl(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.includes('/assets/aistudio/')) return undefined;

  if (
    trimmed.length <= 2048 &&
    (/^https:\/\/\S+$/.test(trimmed) || /^\/src\/assets\/images\/[a-zA-Z0-9._-]+$/.test(trimmed))
  ) {
    return trimmed;
  }

  if (trimmed.length >= 30 && trimmed.length <= MAX_DISPLAY_DATA_URL_CHARS) {
    const parts = trimmed.split(',');
    if (
      parts.length === 2 &&
      /^data:image\/(jpeg|jpg|png|webp|gif);base64$/.test(parts[0]) &&
      parts[1].length >= 4 &&
      /^[A-Za-z0-9+/=]+$/.test(parts[1])
    ) {
      return trimmed;
    }
  }

  return undefined;
}

export function isValidOptionalHttpsUrl(raw?: string | null): boolean {
  if (raw === undefined || raw === null) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return Boolean(sanitizeHttpsUrl(trimmed));
}

export function isValidOptionalDisplayUrl(raw?: string | null): boolean {
  if (raw === undefined || raw === null) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return Boolean(sanitizeDisplayImageUrl(trimmed));
}

export function validateSiteLinks(config: Partial<SiteConfig>): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  if (!isValidOptionalHttpsUrl(config.guideDocUrl)) {
    errors.guideDocUrl =
      'Đường dẫn Google Docs hướng dẫn phải bắt đầu bằng https:// (không chứa khoảng trắng, tối đa 2048 ký tự).';
  }
  if (!isValidOptionalHttpsUrl(config.aiStudioUrl)) {
    errors.aiStudioUrl =
      'Đường dẫn Google AI Studio phải bắt đầu bằng https:// (không chứa khoảng trắng, tối đa 2048 ký tự).';
  }
  if (!isValidOptionalDisplayUrl(config.blueScreenSkyImageUrl)) {
    errors.blueScreenSkyImageUrl =
      'Ảnh hiển thị Blue Screen Sky phải là link https://, ảnh từ Kho Tranh Mẫu, hoặc ảnh tải từ máy (JPG/PNG/WebP/GIF đã nén).';
  }
  if (!isValidOptionalDisplayUrl(config.gateDisplayImageUrl)) {
    errors.gateDisplayImageUrl =
      'Ảnh hiển thị Cổng Vào phải là link https://, ảnh từ Kho Tranh Mẫu, hoặc ảnh tải từ máy (JPG/PNG/WebP/GIF đã nén).';
  }
  if (!isValidOptionalDisplayUrl(config.heroDisplayImageUrl)) {
    errors.heroDisplayImageUrl =
      'Ảnh hiển thị Đại Sảnh phải là link https://, ảnh từ Kho Tranh Mẫu, hoặc ảnh tải từ máy (JPG/PNG/WebP/GIF đã nén).';
  }
  if (!isValidOptionalDisplayUrl(config.pageBgImageUrl)) {
    errors.pageBgImageUrl =
      'Ảnh nền toàn trang phải là link https://, ảnh từ Kho Tranh Mẫu, hoặc ảnh tải từ máy (JPG/PNG/WebP/GIF đã nén).';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

// Strict blueprint-synchronized validation (matches firebase-blueprint.json & firestore.rules)
export function validateEntityDraft(draft: Partial<EntityDraft>): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  const nameLen = draft.name?.trim().length || 0;
  if (nameLen < 2 || nameLen > 120) {
    errors.name = 'Danh xưng nhân vật cần từ 2 đến 120 ký tự.';
  }

  const taglineLen = draft.tagline?.trim().length || 0;
  if (taglineLen < 6 || taglineLen > 280) {
    errors.tagline = 'Lời dẫn tóm tắt cần từ 6 đến 280 ký tự.';
  }

  const loreLen = draft.lore?.trim().length || 0;
  if (loreLen < 15 || loreLen > 4000) {
    errors.lore = 'Điển tích & bối cảnh cần từ 15 đến 4.000 ký tự.';
  }

  const greetingLen = draft.greeting?.trim().length || 0;
  if (greetingLen < 10 || greetingLen > 12000) {
    errors.greeting = 'Lời mở đầu mẫu cần từ 10 đến 12.000 ký tự.';
  }

  if (draft.secretThought !== undefined && draft.secretThought.trim().length > 0) {
    const secLen = draft.secretThought.trim().length;
    if (secLen < 4 || secLen > 800) {
      errors.secretThought = 'Tâm niệm ẩn giấu cần từ 4 đến 800 ký tự.';
    }
  }

  if (
    draft.avatarUrl !== undefined &&
    draft.avatarUrl.trim().length > 0 &&
    !isValidOptionalDisplayUrl(draft.avatarUrl)
  ) {
    errors.avatarUrl =
      'Ảnh chân dung phải là link https://, ảnh từ Kho Tranh Mẫu, hoặc ảnh tải từ máy hợp lệ (JPG/PNG/WebP/GIF dưới 250 KB sau khi nén).';
  }

  if (!isValidOptionalHttpsUrl(draft.aiStudioUrl)) {
    errors.aiStudioUrl =
      'Đường dẫn Google AI Studio phải bắt đầu bằng https:// (không chứa khoảng trắng, tối đa 2048 ký tự).';
  }

  if (!isValidOptionalHttpsUrl(draft.guideDocUrl)) {
    errors.guideDocUrl =
      'Đường dẫn Google Docs hướng dẫn phải bắt đầu bằng https:// (không chứa khoảng trắng, tối đa 2048 ký tự).';
  }

  if (!draft.tags || draft.tags.length === 0 || draft.tags.length > 15) {
    errors.tags = 'Vui lòng chọn từ 1 đến 15 nhãn phân loại.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

// ============================================================================
// Passerby Profile & Frequency Stabilization Pure Logic
// ============================================================================

export const DEFAULT_PASSERBY_TITLES: string[] = [
  'Người Sang Đường 04:44',
  'Kẻ Nghe Loa Cột Điện',
  'Khách Đợi Tàu Trạm 0',
  'Nhân Chứng Lục Dực',
];

export function normalizeCallsign(raw: string, fallbackSeed = 'passerby'): string {
  const withoutAt = raw.trim().replace(/^@+/, '');
  const ascii = withoutAt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .toLowerCase()
    .slice(0, 31);

  if (ascii.length >= 1) {
    return `@${ascii}`;
  }

  const fallbackClean = fallbackSeed
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .toLowerCase()
    .slice(0, 16);
  return `@${fallbackClean || 'passerby'}`;
}

export function buildDefaultPasserbyProfile(
  uid: string,
  googleDisplayName?: string | null,
  googlePhotoUrl?: string | null
): PasserbyProfile {
  const shortCode = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || '0444';
  const rawName = (googleDisplayName || '').trim();
  const displayName =
    rawName.length >= 2 ? rawName.slice(0, 50) : `Người Sang Đường #${shortCode}`;
  const callsign = normalizeCallsign(rawName || `passerby_${shortCode}`, `passerby_${shortCode}`);
  const safeAvatar = sanitizeDisplayImageUrl(googlePhotoUrl || undefined);

  return {
    uid,
    displayName,
    callsign,
    title: DEFAULT_PASSERBY_TITLES[0],
    favoriteFrequency: '04:44 AM · Cột Điện 00',
    ...(safeAvatar ? { avatarUrl: safeAvatar } : {}),
  };
}

export function validatePasserbyProfileDraft(draft: Partial<PasserbyProfileDraft>): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  const displayName = (draft.displayName || '').trim();
  if (displayName.length < 2 || displayName.length > 50) {
    errors.displayName = 'Tên hiển thị Người Sang Đường cần từ 2 đến 50 ký tự.';
  }

  const callsign = (draft.callsign || '').trim();
  if (
    callsign.length < 2 ||
    callsign.length > 32 ||
    !/^@[a-zA-Z0-9_-]+$/.test(callsign)
  ) {
    errors.callsign =
      'Mã tín hiệu phải bắt đầu bằng @, dài 2–32 ký tự và chỉ gồm chữ không dấu, số, _ hoặc -.';
  }

  if (draft.title !== undefined && draft.title.trim().length > 60) {
    errors.title = 'Danh hiệu tối đa 60 ký tự.';
  }

  if (draft.bio !== undefined && draft.bio.trim().length > 240) {
    errors.bio = 'Tiểu sử tín hiệu tối đa 240 ký tự.';
  }

  if (draft.favoriteFrequency !== undefined && draft.favoriteFrequency.trim().length > 40) {
    errors.favoriteFrequency = 'Tần số yêu thích tối đa 40 ký tự.';
  }

  if (
    draft.avatarUrl !== undefined &&
    draft.avatarUrl.trim().length > 0 &&
    !isValidOptionalDisplayUrl(draft.avatarUrl)
  ) {
    errors.avatarUrl =
      'Ảnh đại diện phải là đường dẫn https://, tranh mẫu, hoặc ảnh tải từ máy hợp lệ.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateCommentContent(raw: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (trimmed.length < 2) {
    return {
      valid: false,
      trimmed,
      error: 'Bình luận tín hiệu cần ít nhất 2 ký tự.',
    };
  }
  if (trimmed.length > 600) {
    return {
      valid: false,
      trimmed: trimmed.slice(0, 600),
      error: 'Bình luận tối đa 600 ký tự.',
    };
  }
  return { valid: true, trimmed };
}

export function computeStabilizationState(input: {
  hasLiked: boolean;
  hasSaved: boolean;
  hasCommented: boolean;
}): StabilizationState {
  const missingSteps: StabilizationStepKey[] = input.hasLiked ? [] : ['like'];
  const completedSteps = input.hasLiked ? 1 : 0;
  const percent = input.hasLiked ? 100 : 0;

  return {
    hasLiked: input.hasLiked,
    hasSaved: input.hasSaved,
    hasCommented: input.hasCommented,
    completedSteps,
    totalSteps: 1,
    percent,
    isStabilized: input.hasLiked,
    missingSteps,
  };
}

export function canUnlockEntityAiStudioLink(params: {
  isOwner: boolean;
  stabilization: StabilizationState;
}): boolean {
  return params.isOwner || params.stabilization.isStabilized;
}

export function formatStabilizationStepLabel(step: StabilizationStepKey): string {
  switch (step) {
    case 'like':
      return 'Bấm Thích nhân vật';
    case 'save':
      return 'Lưu hồ sơ nhân vật';
    case 'comment':
      return 'Bình luận vào hồ sơ';
  }
}

export const FREQUENCY_STABILITY_TARGET_LIKES = 10;

export function computeFrequencyStabilityMetric(input: {
  likeCount?: number;
  hasLiked?: boolean;
  targetLikes?: number;
}): FrequencyStabilityMetric {
  const targetLikes = Math.max(
    1,
    Math.floor(
      typeof input.targetLikes === 'number' && Number.isFinite(input.targetLikes)
        ? input.targetLikes
        : FREQUENCY_STABILITY_TARGET_LIKES
    )
  );
  const rawLikes =
    typeof input.likeCount === 'number' && Number.isFinite(input.likeCount)
      ? Math.max(0, Math.floor(input.likeCount))
      : 0;
  const hasLiked = Boolean(input.hasLiked);
  const effectiveLikes = hasLiked ? Math.max(1, rawLikes) : rawLikes;
  const percent = Math.min(100, Math.round((effectiveLikes / targetLikes) * 100));
  const filledSegments = Math.min(10, Math.round(percent / 10));
  const isMaxed = effectiveLikes >= targetLikes;

  let tier: FrequencyStabilityTier;
  let tierLabel: string;

  if (effectiveLikes === 0) {
    tier = 'unstable';
    tierLabel = 'CHƯA ỔN ĐỊNH';
  } else if (percent < 30) {
    tier = 'weak';
    tierLabel = 'TÍN HIỆU YẾU';
  } else if (percent < 50) {
    tier = 'tuning';
    tierLabel = 'ĐANG BẮT SÓNG';
  } else if (percent < 80) {
    tier = 'stable';
    tierLabel = 'ỔN ĐỊNH';
  } else {
    tier = 'peak';
    tierLabel = isMaxed ? 'ỔN ĐỊNH CỰC ĐẠI' : 'CỘNG HƯỞNG CAO';
  }

  return {
    likeCount: effectiveLikes,
    hasLiked,
    targetLikes,
    percent,
    filledSegments,
    tier,
    tierLabel,
    isMaxed,
  };
}

// ============================================================================
// Age Verification & Contaminated Frequency Access Pure Logic
// ============================================================================

export function canAccessContaminatedFrequency(params: {
  isOwner: boolean;
  verificationStatus: AgeVerificationStatus;
}): boolean {
  return params.isOwner || params.verificationStatus === 'approved';
}

export function isValidProofImageDataUrl(raw?: string | null): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.length < 30 || trimmed.length > MAX_DISPLAY_DATA_URL_CHARS) {
    return false;
  }
  const parts = trimmed.split(',');
  return (
    parts.length === 2 &&
    /^data:image\/(jpeg|jpg|png|webp|gif);base64$/.test(parts[0]) &&
    parts[1].length >= 4 &&
    /^[A-Za-z0-9+/=]+$/.test(parts[1])
  );
}

export function validateAgeVerificationDraft(
  draft: Partial<AgeVerificationSubmissionDraft>
): {
  valid: boolean;
  errors: Record<string, string>;
  parsedBirthYear?: number;
} {
  const errors: Record<string, string> = {};

  const requesterName = (draft.requesterName || '').trim();
  if (requesterName.length < 2 || requesterName.length > 50) {
    errors.requesterName = 'Tên hiển thị cần từ 2 đến 50 ký tự.';
  }

  const requesterCallsign = (draft.requesterCallsign || '').trim();
  if (
    requesterCallsign.length < 2 ||
    requesterCallsign.length > 32 ||
    !/^@[a-zA-Z0-9_-]+$/.test(requesterCallsign)
  ) {
    errors.requesterCallsign =
      'Mã tín hiệu cần bắt đầu bằng @, dài 2–32 ký tự không dấu.';
  }

  if (!isValidProofImageDataUrl(draft.proofImageUrl)) {
    errors.proofImageUrl =
      'Vui lòng tải lên ảnh minh chứng hợp lệ từ máy (JPG / PNG / WebP / GIF đã nén dưới 350 KB).';
  }

  let parsedBirthYear: number | undefined;
  const rawYear = draft.declaredBirthYear;
  if (rawYear !== undefined && rawYear !== null && String(rawYear).trim() !== '') {
    const num = Number(String(rawYear).trim());
    if (!Number.isInteger(num) || num < 1920 || num > 2015) {
      errors.declaredBirthYear = 'Năm sinh khai báo cần là số nguyên từ 1920 đến 2015.';
    } else {
      parsedBirthYear = num;
    }
  }

  if (draft.note !== undefined && draft.note.trim().length > 300) {
    errors.note = 'Ghi chú gửi Chủ Quán tối đa 300 ký tự.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    parsedBirthYear,
  };
}

export function formatAgeVerificationStatusLabel(status: AgeVerificationStatus): string {
  switch (status) {
    case 'approved':
      return 'ĐÃ XÁC MINH 18+ · MỞ KHÓA TẦN SỐ Ô NHIỄM';
    case 'pending':
      return 'ĐANG CHỜ CHỦ QUÁN DUYỆT MINH CHỨNG';
    case 'rejected':
      return 'MINH CHỨNG BỊ TỪ CHỐI · CẦN GỬI LẠI';
    case 'none':
    default:
      return 'CHƯA XÁC MINH ĐỘ TUỔI';
  }
}

// ============================================================================
// Entity Visibility Modes (Public vs. Kẻ Dệt Mộng) & Role Management Logic
// ============================================================================

export function normalizeEntityVisibility(raw?: unknown): EntityVisibility {
  return raw === 'dreamweaver' ? 'dreamweaver' : 'public';
}

export function isDreamweaverEntity(
  target: Entity | EntityDraft | EntityVisibility | null | undefined
): boolean {
  if (!target) return false;
  if (typeof target === 'string') return target === 'dreamweaver';
  return target.visibility === 'dreamweaver';
}

export function canAccessDreamweaverEntities(params: {
  isOwner: boolean;
  isDreamweaver: boolean;
}): boolean {
  return Boolean(params.isOwner || params.isDreamweaver);
}

export function formatVisibilityLabel(visibility?: EntityVisibility): string {
  return visibility === 'dreamweaver'
    ? 'Kẻ Dệt Mộng (Chỉ tài khoản Kẻ Dệt Mộng)'
    : 'Công Khai (Mọi Người Qua Đường)';
}

export function formatVisibilityShortBadge(visibility?: EntityVisibility): string {
  return visibility === 'dreamweaver' ? 'KẺ DỆT MỘNG' : 'CÔNG KHAI';
}

export const DREAMWEAVER_EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export function normalizeDreamweaverEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateDreamweaverGrantInput(input: {
  email: string;
  displayName?: string;
  note?: string;
}): {
  valid: boolean;
  normalizedEmail: string;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const normalizedEmail = normalizeDreamweaverEmail(input.email || '');

  if (
    normalizedEmail.length < 5 ||
    normalizedEmail.length > 160 ||
    !DREAMWEAVER_EMAIL_REGEX.test(normalizedEmail)
  ) {
    errors.email = 'Vui lòng nhập địa chỉ email Google hợp lệ (ví dụ: tenban@gmail.com).';
  }

  if (input.displayName !== undefined && input.displayName.trim().length > 60) {
    errors.displayName = 'Tên gợi nhớ tối đa 60 ký tự.';
  }

  if (input.note !== undefined && input.note.trim().length > 200) {
    errors.note = 'Ghi chú tối đa 200 ký tự.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    normalizedEmail,
    errors,
  };
}

export function validateDreamweaverRequestDraft(
  draft: Partial<DreamweaverRequestSubmissionDraft>
): {
  valid: boolean;
  normalizedEmail: string;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const normalizedEmail = normalizeDreamweaverEmail(draft.requesterEmail || '');

  if (
    normalizedEmail.length < 5 ||
    normalizedEmail.length > 160 ||
    !DREAMWEAVER_EMAIL_REGEX.test(normalizedEmail)
  ) {
    errors.requesterEmail = 'Tài khoản cần có địa chỉ email Google hợp lệ.';
  }

  const requesterName = (draft.requesterName || '').trim();
  if (requesterName.length < 2 || requesterName.length > 50) {
    errors.requesterName = 'Tên hiển thị cần từ 2 đến 50 ký tự.';
  }

  const requesterCallsign = (draft.requesterCallsign || '').trim();
  if (
    requesterCallsign.length < 2 ||
    requesterCallsign.length > 32 ||
    !/^@[a-zA-Z0-9_-]+$/.test(requesterCallsign)
  ) {
    errors.requesterCallsign =
      'Mã tín hiệu cần bắt đầu bằng @, dài 2–32 ký tự không dấu.';
  }

  const reason = (draft.reason || '').trim();
  if (reason.length < 10) {
    errors.reason = 'Vui lòng nêu rõ lý do / lời nhắn xin cấp quyền (tối thiểu 10 ký tự).';
  } else if (reason.length > 400) {
    errors.reason = 'Lý do gửi Chủ Quán tối đa 400 ký tự.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    normalizedEmail,
    errors,
  };
}

export function formatDreamweaverRequestStatusLabel(
  status: DreamweaverRequestStatus,
  isDreamweaver?: boolean
): string {
  if (isDreamweaver || status === 'approved') {
    return 'ĐÃ CẤP QUYỀN KẺ DỆT MỘNG';
  }
  switch (status) {
    case 'pending':
      return 'ĐANG CHỜ CHỦ QUÁN DUYỆT QUYỀN DỆT MỘNG';
    case 'rejected':
      return 'YÊU CẦU BỊ TỪ CHỐI · CÓ THỂ GỬI LẠI';
    case 'none':
    default:
      return 'CHƯA CÓ QUYỀN KẺ DỆT MỘNG';
  }
}

