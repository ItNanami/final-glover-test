import React, { useEffect, useRef, useState } from 'react';
import { Check, Eye, Globe, Loader2, Moon, Plus, Upload, X } from 'lucide-react';
import type {
  AnomalyClass,
  Entity,
  EntityDraft,
  EntityMode,
  EntityVisibility,
  ImageFitMode,
  SvgArtVariant,
} from '../types';
import {
  DEFAULT_DISPLAY_SETTINGS,
  normalizeDisplaySettings,
  normalizeTag,
  validateEntityDraft,
} from '../utils/archiveLogic';
import { compressImageFileToDataUrl, estimateDataUrlKb } from '../utils/imageUpload';
import { DisplayImageEditor } from './DisplayImageEditor';

interface RegisterEntityModalProps {
  isOpen: boolean;
  onClose: () => void;
  isOwner: boolean;
  availableTags: string[];
  editingEntity?: Entity | null;
  prefillDraft?: Partial<Entity> | null;
  onSaveEntity: (
    draft: EntityDraft,
    newlyCreatedTags: string[],
    editingEntityId?: string
  ) => Promise<void>;
}

const PRESET_PORTRAITS: Array<{
  label: string;
  avatarUrl?: string;
  svgArtVariant?: SvgArtVariant;
}> = [
  {
    label: 'Chí Thiên Điện Trụ',
    avatarUrl: '/src/assets/images/seraph_powerline_angel_1796480209295.jpg',
  },
  {
    label: 'Nét Lam Lục Dực',
    avatarUrl: '/src/assets/images/original_seraph_klein_lineart_1796485223900.jpg',
  },
  {
    label: 'Bản Khắc Đồng Tử',
    avatarUrl: '/src/assets/images/original_riso_ink_ophanim_1796485223419.jpg',
  },
  {
    label: 'Đình Lưu Số 0',
    avatarUrl: '/src/assets/images/liminal_bus_stop_zero_1796480211427.jpg',
  },
  {
    label: 'Thập Nhị Kính',
    avatarUrl: '/src/assets/images/twelve_eyed_sign_warden_1796480210911.jpg',
  },
  {
    label: 'Ngân Dực Ga Khuya',
    avatarUrl: '/src/assets/images/abandoned_station_seraph_1796480211378.jpg',
  },
  { label: 'Biển Báo Bạc Lỏng', svgArtVariant: 'chrome-signage' },
  { label: 'Đồ Hình Bộ Hành', svgArtVariant: 'ocular-semaphore' },
  { label: 'Hành Lang 4096', svgArtVariant: 'pole-labyrinth' },
  { label: 'Ấn Ký Lục Dực', svgArtVariant: 'klein-wings' },
];

export const RegisterEntityModal: React.FC<RegisterEntityModalProps> = ({
  isOpen,
  onClose,
  isOwner,
  availableTags,
  editingEntity,
  prefillDraft,
  onSaveEntity,
}) => {
  const [name, setName] = useState('');
  const [jpSubtitle, setJpSubtitle] = useState('');
  const [mode, setMode] = useState<EntityMode>('VESSEL // 1:1');
  const [visibility, setVisibility] = useState<EntityVisibility>('public');
  const [anomalyClass, setAnomalyClass] = useState<AnomalyClass>('Euclid');
  const [syncRate, setSyncRate] = useState<number>(92);
  const [author, setAuthor] = useState('Chủ Quán Lưu Trữ');
  const [coordinates, setCoordinates] = useState('35.7101° B · 139.8107° Đ');
  const [tagline, setTagline] = useState('');
  const [appearance, setAppearance] = useState('');
  const [personality, setPersonality] = useState('');
  const [lore, setLore] = useState('');
  const [greeting, setGreeting] = useState('');
  const [secretThought, setSecretThought] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(['#Chí-Thiên', '#Điện-Trụ']);
  const [customTagInput, setCustomTagInput] = useState('');
  const [newTagsAdded, setNewTagsAdded] = useState<string[]>([]);

  const [avatarUrl, setAvatarUrl] = useState<string>(PRESET_PORTRAITS[0].avatarUrl || '');
  const [avatarPosX, setAvatarPosX] = useState<number>(DEFAULT_DISPLAY_SETTINGS.posX);
  const [avatarPosY, setAvatarPosY] = useState<number>(DEFAULT_DISPLAY_SETTINGS.posY);
  const [avatarScale, setAvatarScale] = useState<number>(DEFAULT_DISPLAY_SETTINGS.scale);
  const [avatarFit, setAvatarFit] = useState<ImageFitMode>(DEFAULT_DISPLAY_SETTINGS.fit);
  const [svgArtVariant, setSvgArtVariant] = useState<SvgArtVariant | undefined>(undefined);
  const [aiStudioUrl, setAiStudioUrl] = useState('');
  const [guideDocUrl, setGuideDocUrl] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [uploadAvatarError, setUploadAvatarError] = useState<string | null>(null);
  const [uploadAvatarInfo, setUploadAvatarInfo] = useState<string | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setSubmitError(null);
    setUploadAvatarError(null);
    setUploadAvatarInfo(null);

    const source = editingEntity || prefillDraft;
    if (source) {
      setName(source.name || '');
      setJpSubtitle(source.jpSubtitle || '');
      setMode(
        source.mode === 'CONTAMINATED // 18+'
          ? 'CONTAMINATED // 18+'
          : source.mode === 'LIMINAL // OPW'
            ? 'LIMINAL // OPW'
            : 'VESSEL // 1:1'
      );
      setVisibility(source.visibility === 'dreamweaver' ? 'dreamweaver' : 'public');
      setAnomalyClass(
        source.anomalyClass === 'Safe' ||
          source.anomalyClass === 'Euclid' ||
          source.anomalyClass === 'Seraphic'
          ? source.anomalyClass
          : 'Euclid'
      );
      setSyncRate(typeof source.syncRate === 'number' ? source.syncRate : 92);
      setAuthor(source.author || 'Chủ Quán Lưu Trữ');
      setCoordinates(source.coordinates || '35.7101° B · 139.8107° Đ');
      setTagline(source.tagline || '');
      setAppearance(source.appearance || '');
      setPersonality(source.personality || '');
      setLore(source.lore || '');
      setGreeting(source.greeting || '');
      setSecretThought(source.secretThought || '');
      setAiStudioUrl(source.aiStudioUrl || '');
      setGuideDocUrl(source.guideDocUrl || '');
      if (Array.isArray(source.tags) && source.tags.length > 0) {
        const cleaned = source.tags.map(normalizeTag).filter(Boolean);
        setSelectedTags(cleaned);
        setNewTagsAdded(cleaned);
      }
      const displayNorm = normalizeDisplaySettings({
        posX: source.avatarPosX,
        posY: source.avatarPosY,
        scale: source.avatarScale,
        fit: source.avatarFit,
      });
      setAvatarPosX(displayNorm.posX);
      setAvatarPosY(displayNorm.posY);
      setAvatarScale(displayNorm.scale);
      setAvatarFit(displayNorm.fit);

      if (source.svgArtVariant) {
        setSvgArtVariant(source.svgArtVariant);
        setAvatarUrl('');
      } else {
        setSvgArtVariant(undefined);
        setAvatarUrl(source.avatarUrl || PRESET_PORTRAITS[0].avatarUrl || '');
      }
    } else {
      setName('');
      setJpSubtitle('');
      setMode('VESSEL // 1:1');
      setVisibility('public');
      setAnomalyClass('Euclid');
      setSyncRate(92);
      setAuthor('Chủ Quán Lưu Trữ');
      setCoordinates('35.7101° B · 139.8107° Đ');
      setTagline('');
      setAppearance('');
      setPersonality('');
      setLore('');
      setGreeting('');
      setSecretThought('');
      setAiStudioUrl('');
      setGuideDocUrl('');
      setSelectedTags(['#Chí-Thiên', '#Điện-Trụ']);
      setNewTagsAdded([]);
      setSvgArtVariant(undefined);
      setAvatarUrl(PRESET_PORTRAITS[0].avatarUrl || '');
      setAvatarPosX(DEFAULT_DISPLAY_SETTINGS.posX);
      setAvatarPosY(DEFAULT_DISPLAY_SETTINGS.posY);
      setAvatarScale(DEFAULT_DISPLAY_SETTINGS.scale);
      setAvatarFit(DEFAULT_DISPLAY_SETTINGS.fit);
    }
  }, [isOpen, editingEntity, prefillDraft]);

  if (!isOpen || !isOwner) return null;

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleAddCustomTag = () => {
    const normalized = normalizeTag(customTagInput);
    if (!normalized) return;
    if (!selectedTags.some((t) => t.toLowerCase() === normalized.toLowerCase())) {
      setSelectedTags((prev) => [...prev, normalized]);
    }
    if (!availableTags.some((t) => t.toLowerCase() === normalized.toLowerCase())) {
      setNewTagsAdded((prev) => [...prev, normalized]);
    }
    setCustomTagInput('');
  };

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddCustomTag();
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAvatar(true);
    setUploadAvatarError(null);
    setUploadAvatarInfo(null);
    try {
      const result = await compressImageFileToDataUrl(file, {
        maxWidth: 960,
        maxHeight: 1200,
        maxChars: 330000,
      });
      setAvatarUrl(result.dataUrl);
      setSvgArtVariant(undefined);
      setUploadAvatarInfo(
        `Đã tải & tối ưu ảnh từ máy (${result.kb} KB · ${result.width}×${result.height}) — sẵn sàng lưu lên đám mây.`
      );
      setErrors((prev) => {
        if (!prev.avatarUrl) return prev;
        const next = { ...prev };
        delete next.avatarUrl;
        return next;
      });
    } catch (err) {
      setUploadAvatarError(
        err instanceof Error ? err.message : 'Không thể xử lý tệp ảnh đã chọn.'
      );
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedSecret = secretThought.trim();
    const draft: EntityDraft = {
      name: name.trim(),
      jpSubtitle: jpSubtitle.trim() || undefined,
      mode,
      visibility,
      anomalyClass,
      syncRate,
      tagline: tagline.trim(),
      appearance:
        appearance.trim() || 'Chưa xác định hình tướng vật lý dưới mạng lưới điện cao thế.',
      personality:
        personality.trim() || 'Trầm mặc, tĩnh tại, lặng lẽ quan sát từ tầng dây trên cao.',
      lore: lore.trim(),
      greeting: greeting.trim(),
      secretThought: trimmedSecret.length >= 4 ? trimmedSecret.slice(0, 800) : undefined,
      author: author.trim() || 'Chủ Quán Lưu Trữ',
      coordinates: coordinates.trim() || '35.7101° B · 139.8107° Đ',
      tags: selectedTags,
      avatarUrl: svgArtVariant ? undefined : avatarUrl.trim() || undefined,
      avatarPosX,
      avatarPosY,
      avatarScale,
      avatarFit,
      aiStudioUrl: aiStudioUrl.trim() || undefined,
      guideDocUrl: guideDocUrl.trim() || undefined,
      svgArtVariant,
    };

    const check = validateEntityDraft(draft);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await onSaveEntity(draft, newTagsAdded, editingEntity?.id);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const combinedTagOptions = Array.from(new Set([...availableTags, ...newTagsAdded]));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#070B19]/80 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-entity-title"
    >
      <div className="retro-box w-full max-w-4xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Title Bar */}
        <div className="retro-titlebar shrink-0">
          <div className="flex items-center gap-2 font-bold">
            <span className="text-[#FFE4E6]">✦</span>
            <span id="register-entity-title">
              {editingEntity
                ? `BIÊN TẬP BIỂN BÁO · ${editingEntity.id}`
                : 'KHẮC BIỂN BÁO // FORGE SIGNAGE // 標識作成'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 bg-white text-[#002BFF] border border-[#070B19] font-black text-base leading-none flex items-center justify-center hover:bg-[#E11D48] hover:text-white"
            aria-label="Đóng cửa sổ Khắc Biển Báo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-5 bg-[var(--bg-surface)]">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-dashed border-[var(--border)]">
            <div>
              <h2 className="font-pixel text-xl font-bold text-[var(--text-main)]">
                {editingEntity ? 'Chỉnh Sửa Biển Báo Tần Số' : 'Khắc Biển Báo · Đăng Tải Hồ Sơ Mới'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {visibility === 'dreamweaver'
                  ? 'Chế độ Kẻ Dệt Mộng: Hồ sơ sẽ bị ẩn hoàn toàn khỏi khách công khai; chỉ Chủ Quán và tài khoản được cấp quyền Kẻ Dệt Mộng mới nhìn thấy & truy cập.'
                  : 'Chế độ Công Khai: Hồ sơ sau khi niêm phong sẽ hiển thị công khai ngay tới mọi Người Qua Đường.'}
              </p>
            </div>
          </div>

          {submitError && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-[#E11D48] text-xs font-sans text-[#E11D48]">
              {submitError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Left: Form Inputs */}
            <div className="md:col-span-8 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="entity-name-input" className="block font-sans text-xs font-bold mb-1">
                    Danh Xưng Nhân Vật / Thực Thể *
                  </label>
                  <input
                    id="entity-name-input"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ví dụ: HIKARI · Đệ Cửu Điện Trụ"
                    className="w-full px-3 py-2 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                  />
                  {errors.name && (
                    <p className="mt-1 text-xs text-[#E11D48] font-sans">{errors.name}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="entity-jp-input" className="block font-sans text-xs font-bold mb-1">
                    Phụ Đề Hán-Việt / Minh Văn Phụ
                  </label>
                  <input
                    id="entity-jp-input"
                    type="text"
                    value={jpSubtitle}
                    onChange={(e) => setJpSubtitle(e.target.value)}
                    placeholder="Ví dụ: Đệ Cửu Điện Trụ · Lục Dực Chí Thiên"
                    className="w-full px-3 py-2 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              {/* 2-Mode Dossier Visibility Selector: 1. Public vs 2. Dreamweaver */}
              <div className="space-y-1.5">
                <span className="block font-sans text-xs font-bold">
                  Chế Độ Hồ Sơ (Quyền Truy Cập) *
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="visibility-public-btn"
                    aria-pressed={visibility === 'public'}
                    onClick={() => setVisibility('public')}
                    className={`p-3 border-2 text-left transition-all flex items-start gap-2.5 ${
                      visibility === 'public'
                        ? 'border-[#002BFF] bg-blue-50/80 dark:bg-blue-950/40 shadow-[3px_3px_0px_#002BFF]'
                        : 'border-slate-300 dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#050814] hover:border-[#002BFF]'
                    }`}
                  >
                    <Globe
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        visibility === 'public'
                          ? 'text-[#002BFF] dark:text-[#60A5FA]'
                          : 'text-slate-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-pixel text-xs sm:text-sm font-bold text-[#070B19] dark:text-white">
                        1. CÔNG KHAI (PUBLIC)
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug mt-0.5">
                        Thêm hồ sơ sẽ hiển thị công khai ngay tới tất cả Người Qua Đường.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="visibility-dreamweaver-btn"
                    aria-pressed={visibility === 'dreamweaver'}
                    onClick={() => setVisibility('dreamweaver')}
                    className={`p-3 border-2 text-left transition-all flex items-start gap-2.5 ${
                      visibility === 'dreamweaver'
                        ? 'border-[#6D28D9] bg-[#F5F3FF] dark:bg-[#1E103C] shadow-[3px_3px_0px_#5B21B6]'
                        : 'border-slate-300 dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#050814] hover:border-[#7C3AED]'
                    }`}
                  >
                    <Moon
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        visibility === 'dreamweaver'
                          ? 'text-[#5B21B6] dark:text-[#DDD6FE]'
                          : 'text-slate-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-pixel text-xs sm:text-sm font-bold text-[#5B21B6] dark:text-[#DDD6FE]">
                        2. KẺ DỆT MỘNG (DREAMWEAVER)
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug mt-0.5">
                        Ẩn hoàn toàn với khách thường; chỉ Chủ Quán &amp; tài khoản Kẻ Dệt Mộng mới thấy &amp; truy cập.
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="entity-mode-select" className="block font-sans text-xs font-bold mb-1">
                    Phân Khu Lưu Trữ *
                  </label>
                  <select
                    id="entity-mode-select"
                    value={mode}
                    onChange={(e) => setMode(e.target.value as EntityMode)}
                    className="w-full px-3 py-2 font-sans text-xs bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                  >
                    <option value="VESSEL // 1:1">Tần Số Đơn · Dư Ảnh (SOLO ECHO // 単一波長)</option>
                    <option value="LIMINAL // OPW">Vùng Nhiễu Sóng · Mộng Cảnh Mở (GLITCH REALM // 異常領域)</option>
                    <option value="CONTAMINATED // 18+">☣ Tần Số Ô Nhiễm · Cấm Khu 18+ (CONTAMINATED // 汚染波長)</option>
                  </select>
                  {mode === 'CONTAMINATED // 18+' && (
                    <p className="mt-1 text-[11px] font-sans text-[#E11D48] font-semibold">
                      {visibility === 'dreamweaver'
                        ? 'Hồ sơ này đang ở chế độ Kẻ Dệt Mộng — chỉ Chủ Quán và các tài khoản Kẻ Dệt Mộng mới nhìn thấy & truy cập.'
                        : 'Hồ sơ này sẽ được cách ly trong kho bảo mật 18+ — chỉ Chủ Quán và tài khoản đã được duyệt minh chứng mới đọc được.'}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="entity-anomaly-select"
                    className="block font-sans text-xs font-bold mb-1"
                  >
                    Cấp Độ Dị Thường *
                  </label>
                  <select
                    id="entity-anomaly-select"
                    value={anomalyClass}
                    onChange={(e) => setAnomalyClass(e.target.value as AnomalyClass)}
                    className="w-full px-3 py-2 font-sans text-xs bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                  >
                    <option value="Safe">Tĩnh Lặng (An Toàn)</option>
                    <option value="Euclid">Biến Dị (Khó Lường)</option>
                    <option value="Seraphic">Chí Thiên (Thần Tính)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="entity-author-input" className="block font-sans text-xs font-bold mb-1">
                    Bút Danh Điển Quan
                  </label>
                  <input
                    id="entity-author-input"
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="w-full px-3 py-2 font-sans text-xs bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="entity-tagline-input" className="block font-sans text-xs font-bold mb-1">
                  Lời Dẫn Tóm Tắt Ngoài Thẻ *
                </label>
                <input
                  id="entity-tagline-input"
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Một câu mô tả cô đọng hiển thị ngoài thẻ nhân vật..."
                  className="w-full px-3 py-2 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                />
                {errors.tagline && (
                  <p className="mt-1 text-xs text-[#E11D48] font-sans">{errors.tagline}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="entity-appearance-input"
                    className="block font-sans text-xs font-bold mb-1"
                  >
                    Hình Tướng Biểu Hiện (Ngoại Hình)
                  </label>
                  <textarea
                    id="entity-appearance-input"
                    rows={2}
                    value={appearance}
                    onChange={(e) => setAppearance(e.target.value)}
                    placeholder="Sáu đôi cánh bạc lỏng, vòng hào quang biển báo..."
                    className="w-full p-2.5 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                  />
                </div>

                <div>
                  <label
                    htmlFor="entity-personality-input"
                    className="block font-sans text-xs font-bold mb-1"
                  >
                    Tâm Tính & Quy Luật Ứng Xử
                  </label>
                  <textarea
                    id="entity-personality-input"
                    rows={2}
                    value={personality}
                    onChange={(e) => setPersonality(e.target.value)}
                    placeholder="Điềm tĩnh, thánh khiết mà kỳ dị..."
                    className="w-full p-2.5 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="entity-lore-input" className="block font-sans text-xs font-bold mb-1">
                  Điển Tích & Bối Cảnh Hồ Sơ *
                </label>
                <textarea
                  id="entity-lore-input"
                  rows={3}
                  value={lore}
                  onChange={(e) => setLore(e.target.value)}
                  placeholder="Biên soạn nguồn gốc dị thường, câu chuyện và quy tắc thế giới..."
                  className="w-full p-2.5 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                />
                {errors.lore && (
                  <p className="mt-1 text-xs text-[#E11D48] font-sans">{errors.lore}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="entity-greeting-input"
                    className="block font-sans text-xs font-bold"
                  >
                    Lời Mở Đầu Mẫu (Greeting) *
                  </label>
                  <span
                    className={`font-tech text-[10px] tabular-nums ${
                      greeting.trim().length > 12000
                        ? 'text-[#E11D48] font-bold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {greeting.trim().length.toLocaleString('vi-VN')} / 12.000 ký tự
                  </span>
                </div>
                <textarea
                  id="entity-greeting-input"
                  rows={5}
                  maxLength={12000}
                  value={greeting}
                  onChange={(e) => setGreeting(e.target.value)}
                  placeholder="Cảnh tượng và lời mở đầu mẫu đi kèm hồ sơ nhân vật (tối đa 12.000 ký tự)..."
                  className="w-full p-2.5 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700 resize-y"
                />
                {errors.greeting && (
                  <p className="mt-1 text-xs text-[#E11D48] font-sans">{errors.greeting}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="entity-secret-thought-input"
                  className="flex items-center gap-1.5 font-sans text-xs font-bold mb-1 text-[#0022FF] dark:text-[#60A5FA]"
                >
                  <Eye className="w-3.5 h-3.5 text-[#E11D48]" />
                  <span>Tâm Niệm Ẩn Giấu (Ghi chú nội tâm niêm phong trong hồ sơ)</span>
                </label>
                <textarea
                  id="entity-secret-thought-input"
                  rows={2}
                  value={secretThought}
                  onChange={(e) => setSecretThought(e.target.value)}
                  placeholder="Dòng độc thoại thầm kín trong nội tâm thực thể chưa từng nói thành lời..."
                  className="w-full p-2.5 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                />
              </div>

              {/* Google AI Studio & Google Docs Guide Links */}
              <div className="p-3.5 border-2 border-[#002BFF]/30 bg-[#F8FAFC] dark:bg-[#050814] space-y-3">
                <div className="font-sans text-xs font-bold text-[#002BFF] dark:text-[#60A5FA]">
                  Liên Kết Google AI Studio & Google Docs Hướng Dẫn (Định dạng https://)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="entity-aistudio-url-input"
                      className="block font-sans text-xs font-bold mb-1"
                    >
                      Link Google AI Studio (Để người dùng bấm lấy)
                    </label>
                    <input
                      id="entity-aistudio-url-input"
                      type="url"
                      value={aiStudioUrl}
                      onChange={(e) => setAiStudioUrl(e.target.value)}
                      placeholder="https://aistudio.google.com/..."
                      className="w-full px-3 py-2 font-tech text-xs bg-white dark:bg-[#080E22] border border-slate-300 dark:border-slate-700"
                    />
                    {errors.aiStudioUrl && (
                      <p className="mt-1 text-xs text-[#E11D48] font-sans">{errors.aiStudioUrl}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="entity-guide-doc-url-input"
                      className="block font-sans text-xs font-bold mb-1"
                    >
                      Link Google Docs Hướng Dẫn Riêng (Tùy chọn)
                    </label>
                    <input
                      id="entity-guide-doc-url-input"
                      type="url"
                      value={guideDocUrl}
                      onChange={(e) => setGuideDocUrl(e.target.value)}
                      placeholder="https://docs.google.com/document/d/..."
                      className="w-full px-3 py-2 font-tech text-xs bg-white dark:bg-[#080E22] border border-slate-300 dark:border-slate-700"
                    />
                    {errors.guideDocUrl && (
                      <p className="mt-1 text-xs text-[#E11D48] font-sans">{errors.guideDocUrl}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Multi-Tag Selector + Custom Tag Creator */}
              <div className="space-y-2">
                <label
                  htmlFor="register-custom-tag-input"
                  className="block font-sans text-xs font-bold"
                >
                  Nhãn Tần Số Phân Loại (Chọn hoặc tạo nhãn mới) *
                </label>

                <div className="flex gap-2">
                  <input
                    id="register-custom-tag-input"
                    type="text"
                    value={customTagInput}
                    onChange={(e) => setCustomTagInput(e.target.value)}
                    onKeyDown={handleTagKeyDown}
                    placeholder="Nhập nhãn mới (ví dụ: #Thiên-Nhãn) rồi nhấn Enter..."
                    className="flex-1 px-3 py-1.5 font-tech text-xs bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomTag}
                    className="px-3 py-1.5 bg-[#070B19] dark:bg-[#1E3A8A] text-white font-sans text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm Nhãn</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {combinedTagOptions.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`px-2.5 py-1 font-tech text-[11px] border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#0022FF] text-white border-[#070B19]'
                            : 'bg-[#F8FAFC] dark:bg-[#0D1633] text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
                {errors.tags && <p className="text-xs text-[#E11D48] font-sans">{errors.tags}</p>}
              </div>
            </div>

            {/* Right: Interactive Display Image Editor & Source Picker */}
            <div className="md:col-span-4 space-y-4">
              <DisplayImageEditor
                imageUrl={svgArtVariant ? undefined : avatarUrl}
                svgArtVariant={svgArtVariant}
                name={name || 'Bản Xem Trước'}
                entityId={editingEntity?.id || '#SRPH-MỚI'}
                posX={avatarPosX}
                posY={avatarPosY}
                scale={avatarScale}
                fit={avatarFit}
                showFitToggle
                showRatioToggle
                idPrefix="entity-avatar"
                onChange={(next) => {
                  setAvatarPosX(next.posX);
                  setAvatarPosY(next.posY);
                  setAvatarScale(next.scale);
                  setAvatarFit(next.fit);
                }}
              />

              <div>
                <label htmlFor="avatar-url-input" className="block font-sans text-xs font-bold mb-1">
                  Đường Dẫn Ảnh Display (URL https://)
                </label>
                <input
                  id="avatar-url-input"
                  type="text"
                  value={avatarUrl.startsWith('data:') ? '' : avatarUrl}
                  onChange={(e) => {
                    setAvatarUrl(e.target.value);
                    setSvgArtVariant(undefined);
                    setUploadAvatarInfo(null);
                    setUploadAvatarError(null);
                  }}
                  placeholder={
                    avatarUrl.startsWith('data:')
                      ? 'Đang dùng ảnh tải từ máy (dán URL vào đây để thay thế)'
                      : 'https://... hoặc tải ảnh từ máy bên dưới'
                  }
                  className="w-full px-2.5 py-1.5 font-tech text-xs bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                />
                {errors.avatarUrl && (
                  <p className="mt-1 text-xs text-[#E11D48] font-sans">{errors.avatarUrl}</p>
                )}
              </div>

              <div>
                <span className="block font-sans text-xs font-bold mb-1">
                  Tải Ảnh Từ Máy (Tự Nén &amp; Lưu Công Khai Trên Đám Mây)
                </span>
                <button
                  type="button"
                  disabled={isUploadingAvatar}
                  onClick={() => avatarFileInputRef.current?.click()}
                  className="w-full py-2 px-3 border-2 border-dashed border-[#0022FF] text-[#0022FF] dark:text-[#60A5FA] font-sans text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#0022FF]/5 disabled:opacity-60 transition-colors"
                >
                  {isUploadingAvatar ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang nén &amp; xử lý ảnh...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      <span>Chọn Ảnh Từ Máy (JPG / PNG / WebP / GIF)</span>
                    </>
                  )}
                </button>
                <input
                  ref={avatarFileInputRef}
                  id="avatar-file-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleUploadFile}
                  className="hidden"
                />
                {uploadAvatarError && (
                  <p className="mt-1.5 text-xs text-[#E11D48] font-sans">{uploadAvatarError}</p>
                )}
                {avatarUrl.startsWith('data:image/') && (
                  <div className="mt-1.5 p-2 bg-blue-50 dark:bg-blue-950/40 border border-[#002BFF]/50 flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5 text-[11px] font-sans text-[#002BFF] dark:text-[#93C5FD]">
                      <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        {uploadAvatarInfo ||
                          `Đang dùng ảnh tải từ máy (${estimateDataUrlKb(avatarUrl)} KB) — lưu đồng bộ công khai trên đám mây.`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrl(PRESET_PORTRAITS[0].avatarUrl || '');
                        setUploadAvatarInfo(null);
                        setUploadAvatarError(null);
                      }}
                      className="text-[11px] font-bold text-[#E11D48] hover:underline shrink-0"
                    >
                      Gỡ ảnh
                    </button>
                  </div>
                )}
              </div>

              <div>
                <span className="block font-sans text-xs font-bold mb-1.5">
                  Kho Tranh Nguyên Bản Lưu Trữ Quán
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {PRESET_PORTRAITS.map((presetItem) => (
                    <button
                      key={presetItem.label}
                      type="button"
                      onClick={() => {
                        setUploadAvatarInfo(null);
                        setUploadAvatarError(null);
                        if (presetItem.svgArtVariant) {
                          setSvgArtVariant(presetItem.svgArtVariant);
                          setAvatarUrl('');
                        } else if (presetItem.avatarUrl) {
                          setAvatarUrl(presetItem.avatarUrl);
                          setSvgArtVariant(undefined);
                        }
                      }}
                      className="px-2 py-1.5 text-left font-sans text-[11px] border border-slate-300 dark:border-slate-700 hover:border-[#0022FF] truncate"
                    >
                      {presetItem.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="sync-rate-slider" className="block font-sans text-xs font-bold mb-1">
                  Độ Đồng Điệu Khởi Điểm: {syncRate}%
                </label>
                <input
                  id="sync-rate-slider"
                  type="range"
                  min={50}
                  max={100}
                  value={syncRate}
                  onChange={(e) => setSyncRate(parseInt(e.target.value, 10))}
                  className="w-full accent-[#0022FF]"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t-2 border-[#070B19] dark:border-[#1E3A8A] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 border border-slate-300 dark:border-slate-700 font-sans text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Hủy Bỏ
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 bg-[#0022FF] text-white font-sans text-xs font-bold hover:bg-[#0047AB] disabled:opacity-50 shadow-[4px_4px_0px_#070B19] whitespace-nowrap inline-flex items-center gap-2"
            >
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              <span>{editingEntity ? 'Lưu Cập Nhật Hồ Sơ' : 'Niêm Phong & Đăng Tải'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
