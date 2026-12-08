import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultPasserbyProfile,
  canAccessContaminatedFrequency,
  canAccessDreamweaverEntities,
  canUnlockEntityAiStudioLink,
  computeFrequencyStabilityMetric,
  computeStabilizationState,
  countTagUsage,
  DEFAULT_PRESET_TAGS,
  deleteTagAcrossArchive,
  filterEntities,
  FREQUENCY_STABILITY_TARGET_LIKES,
  formatAgeVerificationStatusLabel,
  formatAnomalyLabel,
  formatDreamweaverRequestStatusLabel,
  formatModeLabel,
  formatModeShortBadge,
  formatModeSubLabel,
  formatVisibilityLabel,
  formatVisibilityShortBadge,
  generateEntityId,
  getDisplayImageStyle,
  isContaminatedEntity,
  isDreamweaverEntity,
  isValidOptionalHttpsUrl,
  isValidProofImageDataUrl,
  mergeCustomTags,
  normalizeCallsign,
  normalizeDisplaySettings,
  normalizeDreamweaverEmail,
  normalizeEntityVisibility,
  normalizePageBgSettings,
  normalizeTag,
  renameTagAcrossArchive,
  sanitizeDisplayImageUrl,
  sanitizeHttpsUrl,
  TWILIGHT_BROADCAST_EVENTS,
  validateAgeVerificationDraft,
  validateCommentContent,
  validateDreamweaverGrantInput,
  validateDreamweaverRequestDraft,
  validateEntityDraft,
  validatePasserbyProfileDraft,
  validateSiteLinks,
} from './archiveLogic';
import { SEED_ENTITIES } from '../data/seedEntities';

test('normalizeTag preserves Vietnamese diacritics and adds single leading #', () => {
  assert.equal(normalizeTag('Chí Thiên'), '#Chí-Thiên');
  assert.equal(normalizeTag('###Điện Trụ 66kV!'), '#Điện-Trụ-66kV');
  assert.equal(normalizeTag('   '), '');
});

test('mergeCustomTags deduplicates case-insensitively while preserving Vietnamese display case', () => {
  const merged = mergeCustomTags(['#Chí-Thiên', '#Điện-Trụ'], ['chí thiên', 'Hư Không']);
  assert.deepEqual(merged, ['#Chí-Thiên', '#Điện-Trụ', '#Hư-Không']);
});

test('renameTagAcrossArchive and deleteTagAcrossArchive update tag catalog and entities safely', () => {
  const sampleEntities = [
    { ...SEED_ENTITIES[0], tags: ['#Chí-Thiên', '#Điện-Trụ'] },
    { ...SEED_ENTITIES[1], tags: ['#Biển-Báo'] },
  ];
  const sampleTags = ['#Chí-Thiên', '#Điện-Trụ', '#Biển-Báo'];

  assert.equal(countTagUsage(sampleEntities, '#chí-thiên'), 1);
  assert.equal(countTagUsage(sampleEntities, '#Biển-Báo'), 1);

  // Rename existing tag to new name
  const renamed = renameTagAcrossArchive(sampleTags, sampleEntities, '#Điện-Trụ', 'Cột Điện 00');
  assert.equal(renamed.ok, true);
  assert.equal(renamed.normalizedNewTag, '#Cột-Điện-00');
  assert.deepEqual(renamed.nextTags, ['#Chí-Thiên', '#Cột-Điện-00', '#Biển-Báo']);
  assert.equal(renamed.affectedEntities.length, 1);
  assert.deepEqual(renamed.nextEntities[0].tags, ['#Chí-Thiên', '#Cột-Điện-00']);

  // Merge rename into existing tag deduplicates cleanly
  const mergedRename = renameTagAcrossArchive(sampleTags, sampleEntities, '#Điện-Trụ', '#Chí-Thiên');
  assert.equal(mergedRename.ok, true);
  assert.deepEqual(mergedRename.nextTags, ['#Chí-Thiên', '#Biển-Báo']);
  assert.deepEqual(mergedRename.nextEntities[0].tags, ['#Chí-Thiên']);

  // Reject empty or identical rename
  assert.equal(renameTagAcrossArchive(sampleTags, sampleEntities, '#Biển-Báo', '   ').ok, false);
  assert.equal(renameTagAcrossArchive(sampleTags, sampleEntities, '#Biển-Báo', '#Biển-Báo').ok, false);

  // Delete tag removes from catalog and gives fallback tag to single-tag entity
  const deleted = deleteTagAcrossArchive(sampleTags, sampleEntities, '#Biển-Báo');
  assert.equal(deleted.ok, true);
  assert.deepEqual(deleted.nextTags, ['#Chí-Thiên', '#Điện-Trụ']);
  assert.equal(deleted.affectedEntities.length, 1);
  assert.deepEqual(deleted.nextEntities[1].tags, ['#Chí-Thiên']);

  // Refuse deleting the very last tag in the archive
  const lastTagBlocked = deleteTagAcrossArchive(['#Chí-Thiên'], sampleEntities, '#Chí-Thiên');
  assert.equal(lastTagBlocked.ok, false);
  assert.ok(lastTagBlocked.error);
});

test('Custom lore terminology helpers return expected Vietnamese and sub-label strings', () => {
  assert.equal(formatModeLabel('VESSEL // 1:1'), 'Tần Số Đơn · Dư Ảnh');
  assert.equal(formatModeLabel('LIMINAL // OPW'), 'Vùng Nhiễu Sóng · Mộng Cảnh Mở');
  assert.equal(formatModeShortBadge('VESSEL // 1:1'), 'TẦN SỐ ĐƠN');
  assert.equal(formatModeShortBadge('LIMINAL // OPW'), 'VÙNG NHIỄU SÓNG');
  assert.equal(formatModeSubLabel('VESSEL // 1:1'), 'SOLO ECHO // 単一波長');
  assert.equal(formatModeSubLabel('LIMINAL // OPW'), 'GLITCH REALM // 異常領域');
  assert.equal(formatAnomalyLabel('Seraphic'), 'Chí Thiên');
  assert.equal(formatAnomalyLabel('Euclid'), 'Biến Dị');
  assert.equal(formatAnomalyLabel('Safe'), 'Tĩnh Lặng');
  assert.ok(TWILIGHT_BROADCAST_EVENTS.length >= 3);
});

test('filterEntities filters by mode, anomalyFilter, multi-tags, and Vietnamese search terms', () => {
  const vessels = filterEntities(SEED_ENTITIES, {
    modeTab: 'VESSEL // 1:1',
    searchQuery: '',
    selectedTags: [],
  });
  assert.equal(vessels.length, 5);

  const seraphicOnly = filterEntities(SEED_ENTITIES, {
    modeTab: 'ALL',
    anomalyFilter: 'Seraphic',
    searchQuery: '',
    selectedTags: [],
  });
  assert.ok(seraphicOnly.length >= 3);
  assert.ok(seraphicOnly.every((e) => e.anomalyClass === 'Seraphic'));

  const seraphicPoles = filterEntities(SEED_ENTITIES, {
    modeTab: 'ALL',
    searchQuery: 'Chí Thiên',
    selectedTags: ['#Điện-Trụ'],
  });
  assert.ok(seraphicPoles.length >= 2);
  assert.ok(seraphicPoles.some((e) => e.id === '#SRPH-042'));
});

test('generateEntityId increments sequentially above highest existing #SRPH-NNN', () => {
  const nextId = generateEntityId(SEED_ENTITIES);
  assert.equal(nextId, '#SRPH-050');
});

test('sanitizeHttpsUrl and validateSiteLinks enforce strict https:// URLs and reject javascript:/http:', () => {
  assert.equal(
    sanitizeHttpsUrl('  https://docs.google.com/document/d/abc123/edit  '),
    'https://docs.google.com/document/d/abc123/edit'
  );
  assert.equal(sanitizeHttpsUrl('https://aistudio.google.com/prompts/123'), 'https://aistudio.google.com/prompts/123');
  assert.equal(sanitizeHttpsUrl('http://insecure.example.com'), undefined);
  assert.equal(sanitizeHttpsUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeHttpsUrl('   '), undefined);
  assert.equal(isValidOptionalHttpsUrl(''), true);
  assert.equal(isValidOptionalHttpsUrl('https://aistudio.google.com/'), true);
  assert.equal(isValidOptionalHttpsUrl('ftp://bad.link'), false);

  const badLinks = validateSiteLinks({
    guideDocUrl: 'javascript:void(0)',
    aiStudioUrl: 'http://aistudio.google.com',
    blueScreenSkyImageUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    gateDisplayImageUrl: 'javascript:evil()',
    heroDisplayImageUrl: '/assets/aistudio/banned.jpg',
    pageBgImageUrl: 'http://insecure.example.com/bg.jpg',
  });
  assert.equal(badLinks.valid, false);
  assert.ok(badLinks.errors.guideDocUrl);
  assert.ok(badLinks.errors.aiStudioUrl);
  assert.ok(badLinks.errors.blueScreenSkyImageUrl);
  assert.ok(badLinks.errors.gateDisplayImageUrl);
  assert.ok(badLinks.errors.heroDisplayImageUrl);
  assert.ok(badLinks.errors.pageBgImageUrl);

  const goodLinks = validateSiteLinks({
    guideDocUrl: 'https://docs.google.com/document/d/demo/view',
    aiStudioUrl: 'https://aistudio.google.com/prompts/new_chat',
    blueScreenSkyImageUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=',
    gateDisplayImageUrl: '/src/assets/images/original_seraph_klein_lineart_1796485223900.jpg',
    heroDisplayImageUrl: 'https://example.com/banner.webp',
    pageBgImageUrl: 'https://example.com/custom-bg.webp',
  });
  assert.equal(goodLinks.valid, true);
});

test('normalizeDisplaySettings, getDisplayImageStyle, and sanitizeDisplayImageUrl clamp values safely', () => {
  assert.deepEqual(normalizeDisplaySettings({ posX: -20, posY: 140, scale: 320, fit: 'contain' }), {
    posX: 0,
    posY: 100,
    scale: 250,
    fit: 'contain',
  });
  assert.deepEqual(normalizeDisplaySettings({}), {
    posX: 50,
    posY: 50,
    scale: 100,
    fit: 'cover',
  });
  assert.deepEqual(
    normalizePageBgSettings({ posX: 120, posY: -10, scale: 80, opacity: 200, blur: 40 }),
    { posX: 100, posY: 0, scale: 100, opacity: 100, blur: 16 }
  );
  assert.deepEqual(normalizePageBgSettings({}), {
    posX: 50,
    posY: 50,
    scale: 100,
    opacity: 55,
    blur: 0,
  });

  const zoomedStyle = getDisplayImageStyle({ posX: 35, posY: 20, scale: 140, fit: 'cover' });
  assert.equal(zoomedStyle.objectFit, 'cover');
  assert.equal(zoomedStyle.objectPosition, '35% 20%');
  assert.equal(zoomedStyle.transformOrigin, '35% 20%');
  assert.equal(zoomedStyle.transform, 'scale(1.40)');

  const defaultStyle = getDisplayImageStyle({ posX: 50, posY: 50, scale: 100, fit: 'cover' });
  assert.equal(defaultStyle.transform, undefined);

  assert.equal(
    sanitizeDisplayImageUrl('/src/assets/images/seraph_powerline_angel_1796480209295.jpg'),
    '/src/assets/images/seraph_powerline_angel_1796480209295.jpg'
  );
  assert.equal(sanitizeDisplayImageUrl('/assets/aistudio/foo.jpg'), undefined);
  assert.equal(sanitizeDisplayImageUrl('https://cdn.example.com/portrait.png'), 'https://cdn.example.com/portrait.png');

  const validWebpDataUrl = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  assert.equal(sanitizeDisplayImageUrl(validWebpDataUrl), validWebpDataUrl);
  assert.equal(sanitizeDisplayImageUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), undefined);
  assert.equal(sanitizeDisplayImageUrl('data:text/html;base64,PHNjcmlwdD48L3NjcmlwdD4='), undefined);
  assert.equal(sanitizeDisplayImageUrl('data:image/png;base64,' + 'A'.repeat(360000)), undefined);
});

test('validateEntityDraft enforces blueprint min/max character limits and optional HTTPS URLs', () => {
  const invalid = validateEntityDraft({
    name: 'A',
    tagline: 'Ngắn',
    lore: 'Quá ngắn',
    greeting: 'Chào',
    secretThought: 'abc',
    aiStudioUrl: 'javascript:alert(1)',
    guideDocUrl: 'not-a-url',
    tags: [],
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.tagline);
  assert.ok(invalid.errors.lore);
  assert.ok(invalid.errors.greeting);
  assert.ok(invalid.errors.secretThought);
  assert.ok(invalid.errors.aiStudioUrl);
  assert.ok(invalid.errors.guideDocUrl);
  assert.ok(invalid.errors.tags);

  const valid = validateEntityDraft({
    name: 'Lục Dực Thiên Sứ',
    tagline: 'Thực thể canh giữ biển báo chạng vạng nơi sân ga.',
    lore: 'Một thực thể siêu thực xuất hiện trên đỉnh cột điện bê tông mỗi chiều hoàng hôn.',
    greeting: 'Ánh chiều ngưng đọng trên vạch sơn trắng, ngươi đến tìm ký ức nào?',
    secretThought: 'Tiếng bước chân này quen thuộc như mùa hạ năm 1999.',
    aiStudioUrl: 'https://aistudio.google.com/prompts/seraph-06',
    guideDocUrl: 'https://docs.google.com/document/d/guide-seraph-06/edit',
    tags: [DEFAULT_PRESET_TAGS[0]],
  });
  assert.equal(valid.valid, true);

  const longValidGreeting = validateEntityDraft({
    name: 'Lục Dực Thiên Sứ',
    tagline: 'Thực thể canh giữ biển báo chạng vạng nơi sân ga.',
    lore: 'Một thực thể siêu thực xuất hiện trên đỉnh cột điện bê tông mỗi chiều hoàng hôn.',
    greeting: 'A'.repeat(12000),
    tags: [DEFAULT_PRESET_TAGS[0]],
  });
  assert.equal(longValidGreeting.valid, true);

  const tooLongGreeting = validateEntityDraft({
    name: 'Lục Dực Thiên Sứ',
    tagline: 'Thực thể canh giữ biển báo chạng vạng nơi sân ga.',
    lore: 'Một thực thể siêu thực xuất hiện trên đỉnh cột điện bê tông mỗi chiều hoàng hôn.',
    greeting: 'A'.repeat(12001),
    tags: [DEFAULT_PRESET_TAGS[0]],
  });
  assert.equal(tooLongGreeting.valid, false);
  assert.ok(tooLongGreeting.errors.greeting);
});

test('Passerby profile helpers normalize Vietnamese callsigns and enforce blueprint validation', () => {
  assert.equal(normalizeCallsign('Người Sang Đường 04'), '@nguoi_sang_duong_04');
  assert.equal(normalizeCallsign('@@@Mộng_Du!!'), '@mong_du');
  assert.equal(normalizeCallsign('   ', 'uid_77'), '@uid_77');

  const def = buildDefaultPasserbyProfile('abc999xyz', 'Hạ Vũ', 'https://example.com/av.png');
  assert.equal(def.displayName, 'Hạ Vũ');
  assert.equal(def.callsign, '@ha_vu');
  assert.equal(def.avatarUrl, 'https://example.com/av.png');

  const badProfile = validatePasserbyProfileDraft({
    displayName: 'A',
    callsign: 'no_at_sign',
    title: 'x'.repeat(65),
    bio: 'y'.repeat(250),
    favoriteFrequency: 'z'.repeat(45),
    avatarUrl: 'javascript:evil()',
  });
  assert.equal(badProfile.valid, false);
  assert.ok(badProfile.errors.displayName);
  assert.ok(badProfile.errors.callsign);
  assert.ok(badProfile.errors.title);
  assert.ok(badProfile.errors.bio);
  assert.ok(badProfile.errors.favoriteFrequency);
  assert.ok(badProfile.errors.avatarUrl);

  const okProfile = validatePasserbyProfileDraft({
    displayName: 'Minh Anh',
    callsign: '@minh_anh_0444',
    title: 'Người Sang Đường 04:44',
    bio: 'Ghi chép tín hiệu dưới cột điện số 00.',
    favoriteFrequency: '04:44 AM · Cột Điện 00',
    avatarUrl: '/src/assets/images/original_seraph_klein_lineart_1796485223900.jpg',
  });
  assert.equal(okProfile.valid, true);
});

test('Frequency Stabilization requires only Like to unlock link for visitors, while Save and Comment remain optional', () => {
  const notLiked = computeStabilizationState({
    hasLiked: false,
    hasSaved: true,
    hasCommented: true,
  });
  assert.equal(notLiked.completedSteps, 0);
  assert.equal(notLiked.totalSteps, 1);
  assert.equal(notLiked.percent, 0);
  assert.equal(notLiked.isStabilized, false);
  assert.deepEqual(notLiked.missingSteps, ['like']);
  assert.equal(canUnlockEntityAiStudioLink({ isOwner: false, stabilization: notLiked }), false);
  assert.equal(canUnlockEntityAiStudioLink({ isOwner: true, stabilization: notLiked }), true);

  const likedOnly = computeStabilizationState({
    hasLiked: true,
    hasSaved: false,
    hasCommented: false,
  });
  assert.equal(likedOnly.completedSteps, 1);
  assert.equal(likedOnly.totalSteps, 1);
  assert.equal(likedOnly.percent, 100);
  assert.equal(likedOnly.isStabilized, true);
  assert.deepEqual(likedOnly.missingSteps, []);
  assert.equal(canUnlockEntityAiStudioLink({ isOwner: false, stabilization: likedOnly }), true);

  assert.equal(validateCommentContent('a').valid, false);
  assert.equal(validateCommentContent('a'.repeat(605)).valid, false);
  assert.equal(validateCommentContent('  Tín hiệu rất rõ!  ').valid, true);

  const savedOnly = filterEntities(SEED_ENTITIES, {
    modeTab: 'SAVED',
    searchQuery: '',
    selectedTags: [],
    savedDisplayIds: ['#SRPH-042', '#SRPH-046'],
  });
  assert.equal(savedOnly.length, 2);
  assert.ok(savedOnly.some((e) => e.id === '#SRPH-042'));
  assert.ok(savedOnly.some((e) => e.id === '#SRPH-046'));
});

test('Contaminated Frequency classification and Age Verification access control work strictly', () => {
  assert.equal(formatModeLabel('CONTAMINATED // 18+'), 'Tần Số Ô Nhiễm · Cấm Khu 18+');
  assert.equal(formatModeShortBadge('CONTAMINATED // 18+'), 'TẦN SỐ Ô NHIỄM');
  assert.equal(formatModeSubLabel('CONTAMINATED // 18+'), 'CONTAMINATED // 汚染波長');
  assert.equal(isContaminatedEntity('CONTAMINATED // 18+'), true);
  assert.equal(isContaminatedEntity('VESSEL // 1:1'), false);

  // Access gate: ONLY owner or approved verification status unlocks Contaminated Frequency
  assert.equal(canAccessContaminatedFrequency({ isOwner: false, verificationStatus: 'none' }), false);
  assert.equal(canAccessContaminatedFrequency({ isOwner: false, verificationStatus: 'pending' }), false);
  assert.equal(canAccessContaminatedFrequency({ isOwner: false, verificationStatus: 'rejected' }), false);
  assert.equal(canAccessContaminatedFrequency({ isOwner: false, verificationStatus: 'approved' }), true);
  assert.equal(canAccessContaminatedFrequency({ isOwner: true, verificationStatus: 'none' }), true);

  assert.ok(formatAgeVerificationStatusLabel('approved').includes('18+'));
  assert.ok(formatAgeVerificationStatusLabel('pending').includes('CHỜ'));

  // Filtering supports CONTAMINATED // 18+
  const contaminatedSample = {
    ...SEED_ENTITIES[0],
    id: '#SRPH-099',
    mode: 'CONTAMINATED // 18+' as const,
  };
  const filteredContaminated = filterEntities([...SEED_ENTITIES, contaminatedSample], {
    modeTab: 'CONTAMINATED // 18+',
    searchQuery: '',
    selectedTags: [],
  });
  assert.equal(filteredContaminated.length, 1);
  assert.equal(filteredContaminated[0].id, '#SRPH-099');
});

test('validateAgeVerificationDraft strictly requires valid base64 proof image and rejects SVG/URL/bad birth years', () => {
  const validProof =
    'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  assert.equal(isValidProofImageDataUrl(validProof), true);
  assert.equal(isValidProofImageDataUrl('https://example.com/id.jpg'), false);
  assert.equal(isValidProofImageDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), false);

  const invalid = validateAgeVerificationDraft({
    requesterName: 'A',
    requesterCallsign: 'invalid_callsign',
    proofImageUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    declaredBirthYear: 2022,
    note: 'x'.repeat(320),
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.requesterName);
  assert.ok(invalid.errors.requesterCallsign);
  assert.ok(invalid.errors.proofImageUrl);
  assert.ok(invalid.errors.declaredBirthYear);
  assert.ok(invalid.errors.note);

  const valid = validateAgeVerificationDraft({
    requesterName: 'Linh Chi',
    requesterCallsign: '@linh_chi_0444',
    proofImageUrl: validProof,
    declaredBirthYear: '2001',
    note: 'Đã che toàn bộ thông tin cá nhân, chỉ để lại năm sinh.',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.parsedBirthYear, 2001);
});

test('computeFrequencyStabilityMetric maps like counts to percentages, segments, and Vietnamese tiers cleanly', () => {
  assert.equal(FREQUENCY_STABILITY_TARGET_LIKES, 10);

  const zero = computeFrequencyStabilityMetric({ likeCount: 0, hasLiked: false });
  assert.equal(zero.percent, 0);
  assert.equal(zero.filledSegments, 0);
  assert.equal(zero.tier, 'unstable');
  assert.equal(zero.tierLabel, 'CHƯA ỔN ĐỊNH');
  assert.equal(zero.isMaxed, false);

  const weak = computeFrequencyStabilityMetric({ likeCount: 1, hasLiked: true });
  assert.equal(weak.percent, 10);
  assert.equal(weak.filledSegments, 1);
  assert.equal(weak.tier, 'weak');
  assert.equal(weak.hasLiked, true);

  const tuning = computeFrequencyStabilityMetric({ likeCount: 3, hasLiked: false });
  assert.equal(tuning.percent, 30);
  assert.equal(tuning.filledSegments, 3);
  assert.equal(tuning.tier, 'tuning');
  assert.equal(tuning.tierLabel, 'ĐANG BẮT SÓNG');

  const stable = computeFrequencyStabilityMetric({ likeCount: 6, hasLiked: true });
  assert.equal(stable.percent, 60);
  assert.equal(stable.filledSegments, 6);
  assert.equal(stable.tier, 'stable');
  assert.equal(stable.tierLabel, 'ỔN ĐỊNH');

  const high = computeFrequencyStabilityMetric({ likeCount: 8, hasLiked: false });
  assert.equal(high.percent, 80);
  assert.equal(high.tier, 'peak');
  assert.equal(high.tierLabel, 'CỘNG HƯỞNG CAO');
  assert.equal(high.isMaxed, false);

  const maxed = computeFrequencyStabilityMetric({ likeCount: 24, hasLiked: true });
  assert.equal(maxed.percent, 100);
  assert.equal(maxed.filledSegments, 10);
  assert.equal(maxed.tier, 'peak');
  assert.equal(maxed.tierLabel, 'ỔN ĐỊNH CỰC ĐẠI');
  assert.equal(maxed.isMaxed, true);
  assert.equal(maxed.likeCount, 24);

  // Clamps negative / NaN values and guarantees at least 1 like when hasLiked is true
  const clamped = computeFrequencyStabilityMetric({ likeCount: -5, hasLiked: false });
  assert.equal(clamped.likeCount, 0);
  assert.equal(clamped.percent, 0);

  const optimisticLiked = computeFrequencyStabilityMetric({ likeCount: 0, hasLiked: true });
  assert.equal(optimisticLiked.likeCount, 1);
  assert.equal(optimisticLiked.percent, 10);
});

test('Dreamweaver visibility mode, access gating, email validation, and DREAMWEAVER tab filter work strictly', () => {
  assert.equal(normalizeEntityVisibility('dreamweaver'), 'dreamweaver');
  assert.equal(normalizeEntityVisibility('public'), 'public');
  assert.equal(normalizeEntityVisibility(undefined), 'public');
  assert.equal(isDreamweaverEntity('dreamweaver'), true);
  assert.equal(isDreamweaverEntity('public'), false);
  assert.equal(formatVisibilityShortBadge('dreamweaver'), 'KẺ DỆT MỘNG');
  assert.equal(formatVisibilityShortBadge('public'), 'CÔNG KHAI');
  assert.ok(formatVisibilityLabel('dreamweaver').includes('Kẻ Dệt Mộng'));

  assert.equal(canAccessDreamweaverEntities({ isOwner: false, isDreamweaver: false }), false);
  assert.equal(canAccessDreamweaverEntities({ isOwner: false, isDreamweaver: true }), true);
  assert.equal(canAccessDreamweaverEntities({ isOwner: true, isDreamweaver: false }), true);

  assert.equal(normalizeDreamweaverEmail('  User.Name+01@GMAIL.COM  '), 'user.name+01@gmail.com');

  const invalidGrant = validateDreamweaverGrantInput({
    email: 'not-an-email',
    displayName: 'a'.repeat(65),
    note: 'b'.repeat(210),
  });
  assert.equal(invalidGrant.valid, false);
  assert.ok(invalidGrant.errors.email);
  assert.ok(invalidGrant.errors.displayName);
  assert.ok(invalidGrant.errors.note);

  const validGrant = validateDreamweaverGrantInput({
    email: '  Dreamer.07@Gmail.com ',
    displayName: 'Kẻ Dệt Mộng 07',
    note: 'Thành viên vòng kín đợt 1',
  });
  assert.equal(validGrant.valid, true);
  assert.equal(validGrant.normalizedEmail, 'dreamer.07@gmail.com');

  const dreamweaverSample = {
    ...SEED_ENTITIES[0],
    id: '#SRPH-088',
    visibility: 'dreamweaver' as const,
  };
  const dreamweaverOnly = filterEntities([...SEED_ENTITIES, dreamweaverSample], {
    modeTab: 'DREAMWEAVER',
    searchQuery: '',
    selectedTags: [],
  });
  assert.equal(dreamweaverOnly.length, 1);
  assert.equal(dreamweaverOnly[0].id, '#SRPH-088');
});

test('validateDreamweaverRequestDraft and formatDreamweaverRequestStatusLabel validate fields and status accurately', () => {
  const invalid = validateDreamweaverRequestDraft({
    requesterEmail: 'invalid-email',
    requesterName: 'A',
    requesterCallsign: 'no_at_sign',
    reason: 'Quá ngắn',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.requesterEmail);
  assert.ok(invalid.errors.requesterName);
  assert.ok(invalid.errors.requesterCallsign);
  assert.ok(invalid.errors.reason);

  const tooLong = validateDreamweaverRequestDraft({
    requesterEmail: 'dreamer@gmail.com',
    requesterName: 'Người Mộng 01',
    requesterCallsign: '@mong_01',
    reason: 'x'.repeat(405),
  });
  assert.equal(tooLong.valid, false);
  assert.ok(tooLong.errors.reason);

  const valid = validateDreamweaverRequestDraft({
    requesterEmail: '  Dreamer.One@Gmail.COM ',
    requesterName: 'Người Dệt Sóng',
    requesterCallsign: '@det_song_07',
    reason: 'Tôi muốn tham gia tầng Kẻ Dệt Mộng để đọc các hồ sơ giới hạn cùng hội.',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.normalizedEmail, 'dreamer.one@gmail.com');
  assert.deepEqual(valid.errors, {});

  assert.ok(formatDreamweaverRequestStatusLabel('none', false).includes('CHƯA CÓ'));
  assert.ok(formatDreamweaverRequestStatusLabel('pending', false).includes('CHỜ'));
  assert.ok(formatDreamweaverRequestStatusLabel('rejected', false).includes('TỪ CHỐI'));
  assert.ok(formatDreamweaverRequestStatusLabel('approved', false).includes('ĐÃ CẤP'));
  assert.ok(formatDreamweaverRequestStatusLabel('none', true).includes('ĐÃ CẤP'));
});

