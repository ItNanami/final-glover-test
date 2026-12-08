import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Link2,
  Lock,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Entity, EntityComment, PasserbyProfile } from '../types';
import {
  buildDefaultPasserbyProfile,
  canUnlockEntityAiStudioLink,
  computeStabilizationState,
  formatAnomalyLabel,
  formatModeShortBadge,
  formatModeSubLabel,
  formatVisibilityLabel,
  isDreamweaverEntity,
  sanitizeHttpsUrl,
} from '../utils/archiveLogic';
import {
  addEntityCommentToCloud,
  deleteEntityCommentFromCloud,
  fetchEntityLikeCount,
  subscribeEntityEngagement,
  toggleEntityLikeInCloud,
} from '../services/firebase';
import { EntityArtwork } from './EntityArtwork';
import { FrequencyStabilizationPanel } from './FrequencyStabilizationPanel';

interface EntityDetailModalProps {
  entity: Entity | null;
  onClose: () => void;
  user: User | null;
  isOwner: boolean;
  passerbyProfile: PasserbyProfile | null;
  isSaved: boolean;
  siteGuideDocUrl?: string;
  siteAiStudioUrl?: string;
  onSignInPasserby: () => Promise<void>;
  onOpenPasserbyProfile: () => void;
  onToggleSaveEntity: (entity: Entity, currentlySaved: boolean) => Promise<void>;
  onLikeChange?: (entityId: string, hasLiked: boolean, likeCount: number) => void;
  onEditEntity: (entity: Entity) => void;
  onDeleteEntity: (entity: Entity) => Promise<void>;
}

export const EntityDetailModal: React.FC<EntityDetailModalProps> = ({
  entity,
  onClose,
  user,
  isOwner,
  passerbyProfile,
  isSaved,
  siteGuideDocUrl,
  siteAiStudioUrl,
  onSignInPasserby,
  onOpenPasserbyProfile,
  onToggleSaveEntity,
  onLikeChange,
  onEditEntity,
  onDeleteEntity,
}) => {
  const [copiedType, setCopiedType] = useState<'aiStudio' | 'guideDoc' | null>(null);
  const [activeLinkPanel, setActiveLinkPanel] = useState<'guideDoc' | 'aiStudio' | null>(null);
  const [showSecretThought, setShowSecretThought] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [likeCount, setLikeCount] = useState(0);
  const [hasLiked, setHasLiked] = useState(false);
  const [comments, setComments] = useState<EntityComment[]>([]);
  const [highlightLockNotice, setHighlightLockNotice] = useState(false);
  const stabilizationRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!entity) return;
    setCopiedType(null);
    setActiveLinkPanel(null);
    setShowSecretThought(false);
    setConfirmDelete(false);
    setDeleteError(null);
    setHighlightLockNotice(false);
    setLikeCount(0);
    setHasLiked(false);
    setComments([]);

    const unsub = subscribeEntityEngagement(
      entity.id,
      user?.uid ?? null,
      {
        onLikeCount: setLikeCount,
        onUserLiked: setHasLiked,
        onComments: setComments,
      },
      entity.mode,
      entity.visibility
    );

    return () => unsub();
  }, [entity, user?.uid]);

  if (!entity) return null;

  const hasCommented = Boolean(user && comments.some((c) => c.userId === user.uid));
  const stabilization = computeStabilizationState({
    hasLiked,
    hasSaved: isSaved,
    hasCommented,
  });
  const isAiStudioLinkUnlocked = canUnlockEntityAiStudioLink({
    isOwner,
    stabilization,
  });

  const isLiminal = entity.mode === 'LIMINAL // OPW';
  const isContaminated = entity.mode === 'CONTAMINATED // 18+';
  const isDreamweaver = isDreamweaverEntity(entity);
  const charAiStudioUrl = sanitizeHttpsUrl(entity.aiStudioUrl);
  const fallbackAiStudioUrl = sanitizeHttpsUrl(siteAiStudioUrl);
  const resolvedAiStudioUrl = charAiStudioUrl || fallbackAiStudioUrl;

  const charGuideDocUrl = sanitizeHttpsUrl(entity.guideDocUrl);
  const fallbackGuideDocUrl = sanitizeHttpsUrl(siteGuideDocUrl);
  const resolvedGuideDocUrl = charGuideDocUrl || fallbackGuideDocUrl;

  const handleCopyText = async (text: string, kind: 'aiStudio' | 'guideDoc') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Clipboard fallback
    }
  };

  const handleTriggerGuideDocLink = () => {
    setActiveLinkPanel((prev) => (prev === 'guideDoc' ? null : 'guideDoc'));
  };

  const handleTriggerAiStudioLink = async () => {
    setActiveLinkPanel('aiStudio');
    if (!isAiStudioLinkUnlocked) {
      setHighlightLockNotice(true);
      window.setTimeout(() => {
        stabilizationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 40);
      return;
    }
    if (resolvedAiStudioUrl) {
      await handleCopyText(resolvedAiStudioUrl, 'aiStudio');
    }
  };

  const handleToggleLike = async () => {
    const nextLiked = await toggleEntityLikeInCloud(
      entity.id,
      hasLiked,
      entity.mode,
      entity.visibility
    );
    const optimisticCount = Math.max(0, likeCount + (nextLiked ? 1 : -1));
    setHasLiked(nextLiked);
    setLikeCount(optimisticCount);
    onLikeChange?.(entity.id, nextLiked, optimisticCount);
    const freshCount = await fetchEntityLikeCount(entity.id, entity.mode, entity.visibility);
    const syncedCount = nextLiked ? Math.max(1, freshCount) : freshCount;
    setLikeCount(syncedCount);
    onLikeChange?.(entity.id, nextLiked, syncedCount);
  };

  const handleToggleSave = async () => {
    await onToggleSaveEntity(entity, isSaved);
  };

  const handleSubmitComment = async (content: string) => {
    if (!user) return;
    const activeProfile =
      passerbyProfile || buildDefaultPasserbyProfile(user.uid, user.displayName, user.photoURL);
    await addEntityCommentToCloud(
      entity.id,
      content,
      activeProfile,
      isOwner,
      entity.mode,
      entity.visibility
    );
  };

  const handleDeleteComment = async (commentId: string) => {
    await deleteEntityCommentFromCloud(entity.id, commentId, entity.mode, entity.visibility);
  };

  const handleConfirmDelete = async () => {
    if (!isOwner) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteEntity(entity);
      onClose();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-[#040712]/82 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entity-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="retro-box w-full max-w-[900px] max-h-[92vh] flex flex-col overflow-hidden">
        {/* Retro Window Titlebar */}
        <div className="retro-titlebar shrink-0">
          <span className="truncate font-bold">
            HỒ_SƠ_THỰC_THỂ://{entity.id} — {entity.name}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ hồ sơ nhân vật"
              className="w-6 h-6 bg-white text-[#002BFF] border border-[#070B19] font-black text-base leading-none flex items-center justify-center hover:bg-[#E11D48] hover:text-white transition-colors"
            >
              ×
            </button>
          </div>
        </div>

        {/* Pure Character Dossier Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 bg-[var(--bg-surface)]">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Left 5 cols: Portrait + Technical Metadata + Utility Actions */}
            <div className="md:col-span-5 space-y-2.5">
              <div className="aspect-[4/4.8] border-2 border-[var(--border)] bg-[#070B19] overflow-hidden">
                {entity.videoUrl ? (
                  <video
                    src={entity.videoUrl}
                    controls
                    loop
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <EntityArtwork
                    avatarUrl={entity.avatarUrl}
                    svgArtVariant={entity.svgArtVariant}
                    name={entity.name}
                    entityId={entity.id}
                    posX={entity.avatarPosX}
                    posY={entity.avatarPosY}
                    scale={entity.avatarScale}
                    fit={entity.avatarFit}
                    disableDuotone
                    className="w-full h-full"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="p-2 border border-[var(--border)] bg-[var(--bg-sub)] font-tech">
                  <div className="text-[10px] text-[var(--text-muted)]">ĐỘ ĐỒNG BỘ</div>
                  <div className="font-bold text-[var(--cobalt)] text-sm tabular-nums">
                    {entity.syncRate}%
                  </div>
                </div>
                <div className="p-2 border border-[var(--border)] bg-[var(--bg-sub)] font-tech">
                  <div className="text-[10px] text-[var(--text-muted)]">CẤP DỊ THƯỜNG</div>
                  <div className="font-bold text-[var(--crimson)] text-sm">
                    {formatAnomalyLabel(entity.anomalyClass).toUpperCase()}
                  </div>
                </div>
              </div>

              <div className="p-2.5 border border-[var(--border)] bg-[var(--bg-sub)] font-tech text-[10px] text-[var(--text-muted)] space-y-1">
                <div>
                  TỌA ĐỘ: <strong className="text-[var(--text-main)]">{entity.coordinates}</strong>
                </div>
                <div>
                  PHÂN LOẠI:{' '}
                  <strong className="text-[var(--cobalt)]">{formatModeSubLabel(entity.mode)}</strong>
                </div>
                <div>
                  CHẾ ĐỘ:{' '}
                  <strong
                    className={
                      isDreamweaver
                        ? 'text-[#6D28D9] dark:text-[#C4B5FD]'
                        : 'text-[var(--text-main)]'
                    }
                  >
                    {formatVisibilityLabel(entity.visibility)}
                  </strong>
                </div>
                {entity.jpSubtitle && (
                  <div>
                    MINH VĂN: <strong className="text-[var(--text-main)]">{entity.jpSubtitle}</strong>
                  </div>
                )}
              </div>

              {/* Dedicated Expandable Google Docs Guide Panel */}
              {activeLinkPanel === 'guideDoc' && (
                <div
                  data-testid="guide-doc-link-panel"
                  className="p-3 border-2 border-[var(--cobalt)] bg-[var(--bg-sub)] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-tech text-[10px] font-bold text-[var(--cobalt)]">
                      ✦ LINK GOOGLE DOCS HƯỚNG DẪN
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveLinkPanel(null)}
                      className="font-tech text-[10px] text-[var(--text-muted)] hover:text-[var(--crimson)] underline"
                    >
                      Thu gọn
                    </button>
                  </div>

                  {resolvedGuideDocUrl ? (
                    <>
                      <input
                        type="text"
                        readOnly
                        value={resolvedGuideDocUrl}
                        aria-label="Đường dẫn Google Docs hướng dẫn"
                        onFocus={(e) => e.currentTarget.select()}
                        className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border)] font-tech text-[10px] text-[var(--text-main)]"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={resolvedGuideDocUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 bg-[#002BFF] text-white border border-[#070B19] font-pixel text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#1D4ED8] transition-colors"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>MỞ GOOGLE DOCS</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyText(resolvedGuideDocUrl, 'guideDoc')}
                          className="px-2.5 py-1.5 bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border)] font-pixel text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[var(--cobalt)] hover:text-white transition-colors"
                        >
                          {copiedType === 'guideDoc' ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedType === 'guideDoc' ? 'ĐÃ CHÉP LINK' : 'SAO CHÉP LINK'}</span>
                        </button>
                      </div>
                      {!charGuideDocUrl && fallbackGuideDocUrl && (
                        <p className="font-tech text-[10px] text-[var(--text-muted)]">
                          Đang dùng link Google Docs hướng dẫn chung của Chủ Quán.
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                        Chủ Quán chưa gắn link Google Docs hướng dẫn cho hồ sơ này.
                      </p>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => onEditEntity(entity)}
                          className="px-2.5 py-1.5 bg-[#002BFF] text-white border border-[#070B19] font-pixel text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>GẮN LINK GG DOCS</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Dedicated Expandable Google AI Studio Link Panel (Gated by Frequency Stabilization) */}
              {activeLinkPanel === 'aiStudio' && (
                <div
                  data-testid={
                    isAiStudioLinkUnlocked ? 'ai-studio-link-panel' : 'ai-studio-locked-panel'
                  }
                  className="p-3 border-2 border-[var(--crimson)] bg-[var(--bg-sub)] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-tech text-[10px] font-bold text-[var(--crimson)] inline-flex items-center gap-1">
                      {!isAiStudioLinkUnlocked && <Lock className="w-3 h-3" />}
                      <span>
                        {isAiStudioLinkUnlocked
                          ? '✦ LINK GOOGLE AI STUDIO'
                          : 'KHÓA LINK · CẦN BẤM THÍCH'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveLinkPanel(null)}
                      className="font-tech text-[10px] text-[var(--text-muted)] hover:text-[var(--crimson)] underline"
                    >
                      Thu gọn
                    </button>
                  </div>

                  {!isAiStudioLinkUnlocked ? (
                    <div className="space-y-2">
                      <p className="text-xs text-[var(--text-main)] leading-relaxed">
                        Bạn chỉ cần <strong>Bấm Thích nhân vật</strong> trong mục <strong>Ổn Định Tần Số</strong> bên dưới để mở khóa lấy link Google AI Studio.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setHighlightLockNotice(true);
                          stabilizationRef.current?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'nearest',
                          });
                        }}
                        className="px-2.5 py-1.5 bg-[#002BFF] text-white border border-[#070B19] font-pixel text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#1D4ED8] transition-colors"
                      >
                        <span>ĐI TỚI BẤM THÍCH ↓</span>
                      </button>
                    </div>
                  ) : resolvedAiStudioUrl ? (
                    <>
                      <input
                        type="text"
                        readOnly
                        value={resolvedAiStudioUrl}
                        aria-label="Đường dẫn Google AI Studio của nhân vật"
                        onFocus={(e) => e.currentTarget.select()}
                        className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border)] font-tech text-[10px] text-[var(--text-main)]"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyText(resolvedAiStudioUrl, 'aiStudio')}
                          className="px-2.5 py-1.5 bg-[#002BFF] text-white border border-[#070B19] font-pixel text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#1D4ED8] transition-colors"
                        >
                          {copiedType === 'aiStudio' ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedType === 'aiStudio' ? 'ĐÃ CHÉP LINK' : 'SAO CHÉP LINK'}</span>
                        </button>
                        <a
                          href={resolvedAiStudioUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 bg-[#E11D48] text-white border border-[#070B19] font-pixel text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#BE123C] transition-colors"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>MỞ GG AI STUDIO</span>
                        </a>
                      </div>
                      {!charAiStudioUrl && fallbackAiStudioUrl && (
                        <p className="font-tech text-[10px] text-[var(--text-muted)]">
                          Đang dùng link Google AI Studio mặc định của Lưu Trữ Quán.
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                        Chủ Quán chưa gắn link Google AI Studio cho nhân vật này.
                      </p>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => onEditEntity(entity)}
                          className="px-2.5 py-1.5 bg-[#E11D48] text-white border border-[#070B19] font-pixel text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>GẮN LINK AI STUDIO</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right 7 cols: Full Character Dossier Info */}
            <div className="md:col-span-7 flex flex-col justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span
                    className="px-2 py-0.5 font-pixel-block text-[11px] border"
                    style={
                      isContaminated
                        ? {
                            backgroundColor: '#18040E',
                            color: '#FFE4E6',
                            borderColor: '#E11D48',
                          }
                        : {
                            backgroundColor: isLiminal ? '#E11D48' : '#002BFF',
                            color: '#FFFFFF',
                            borderColor: '#070B19',
                          }
                    }
                  >
                    {isContaminated ? '☣ ' : ''}
                    {formatModeShortBadge(entity.mode)}
                  </span>
                  {isDreamweaver && (
                    <span
                      data-testid="dreamweaver-detail-badge"
                      className="px-2 py-0.5 font-pixel-block text-[11px] border bg-[#5B21B6] text-[#F5F3FF] border-[#C4B5FD]"
                    >
                      ☾ KẺ DỆT MỘNG
                    </span>
                  )}
                  <span className="font-tech text-xs text-[var(--text-muted)]">{entity.id}</span>
                  <span className="font-tech text-[11px] text-[var(--text-muted)] ml-auto">
                    Tác giả: {entity.author}
                  </span>
                </div>

                <h2
                  id="entity-modal-title"
                  className="font-pixel-block text-xl sm:text-2xl text-[var(--text-main)] leading-snug mb-1"
                >
                  {entity.name}
                </h2>
                <p className="font-tech text-xs text-[var(--cobalt)] mb-3.5">{entity.tagline}</p>

                {/* Lore Box */}
                <div className="font-pixel text-xs font-bold text-[var(--crimson)] mb-1">
                  ✦ ĐIỂN TÍCH & BỐI CẢNH HỒ SƠ (LORE)
                </div>
                <div className="p-3 bg-[var(--bg-sub)] border-l-4 border-[var(--cobalt)] text-[13px] leading-relaxed whitespace-pre-line mb-3.5 text-[var(--text-main)]">
                  {entity.lore}
                </div>

                {/* Appearance & Personality */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3.5 text-xs">
                  <div className="p-2.5 border border-[var(--border)] bg-[var(--bg-surface)]">
                    <div className="font-pixel text-[11px] font-bold text-[var(--cobalt)] mb-1">
                      HÌNH TƯỚNG
                    </div>
                    <p className="text-[var(--text-muted)] leading-relaxed">{entity.appearance}</p>
                  </div>
                  <div className="p-2.5 border border-[var(--border)] bg-[var(--bg-surface)]">
                    <div className="font-pixel text-[11px] font-bold text-[var(--cobalt)] mb-1">
                      TÂM TÍNH
                    </div>
                    <p className="text-[var(--text-muted)] leading-relaxed">{entity.personality}</p>
                  </div>
                </div>

                {/* Sample Opening / Greeting Dossier Section */}
                <div className="font-pixel text-xs font-bold text-[var(--cobalt)] mb-1">
                  ✦ LỜI MỞ ĐẦU MẪU (GREETING)
                </div>
                <div className="p-3 border-2 border-dashed border-[var(--border)] bg-[var(--bg-surface)] text-[13px] leading-relaxed whitespace-pre-line break-words max-h-[420px] overflow-y-auto mb-3.5 text-[var(--text-main)]">
                  {entity.greeting}
                </div>

                {/* Optional Static Secret Note Stored in Dossier */}
                {entity.secretThought && (
                  <div className="mb-3.5">
                    <button
                      type="button"
                      onClick={() => setShowSecretThought((prev) => !prev)}
                      aria-expanded={showSecretThought}
                      className="px-2.5 py-1.5 bg-[#070B19] text-white border border-[var(--border)] hover:bg-[#E11D48] font-pixel text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
                    >
                      {showSecretThought ? (
                        <EyeOff className="w-3.5 h-3.5 text-[#FFE4E6]" />
                      ) : (
                        <Eye className="w-3.5 h-3.5 text-[#E11D48]" />
                      )}
                      <span>
                        {showSecretThought ? 'ẨN TÂM NIỆM NIÊM PHONG' : 'MỞ TÂM NIỆM ẨN GIẤU'}
                      </span>
                    </button>

                    {showSecretThought && (
                      <div className="mt-2 p-3 bg-[var(--bg-sub)] border-2 border-dashed border-[var(--crimson)] text-xs leading-relaxed text-[var(--text-main)]">
                        <div className="font-tech text-[10px] font-bold text-[var(--crimson)] mb-1">
                          ✦ GHI CHÚ NỘI TÂM NIÊM PHONG
                        </div>
                        <p className="italic">{entity.secretThought}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Tags */}
                <div className="flex flex-wrap gap-1.5">
                  {entity.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 font-tech text-[10px] bg-[var(--bg-sub)] text-[var(--cobalt)] border border-[var(--border)]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                {deleteError && (
                  <p className="mt-3 p-2 bg-rose-50 dark:bg-rose-950/40 border border-[#E11D48] text-xs text-[#E11D48]">
                    {deleteError}
                  </p>
                )}
              </div>

              {/* Owner Delete Confirmation */}
              {isOwner && confirmDelete && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border-2 border-[#E11D48] space-y-2">
                  <div className="flex items-start gap-2 text-xs text-[var(--text-main)]">
                    <AlertTriangle className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
                    <span>
                      Xác nhận xóa vĩnh viễn hồ sơ <strong>{entity.name}</strong>?
                    </span>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1 border border-[var(--border)] bg-[var(--bg-surface)] text-xs font-bold"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={handleConfirmDelete}
                      className="px-2.5 py-1 bg-[#E11D48] text-white text-xs font-bold"
                    >
                      {isDeleting ? 'Đang xóa...' : 'Xác Nhận Xóa'}
                    </button>
                  </div>
                </div>
              )}

              {/* Bottom Action Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-dashed border-[var(--border)]">
                <div className="flex flex-wrap items-center gap-1.5">
                  {isOwner && (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditEntity(entity)}
                        className="px-2.5 py-1.5 border-2 border-[var(--border)] bg-[var(--bg-sub)] text-[var(--text-main)] hover:bg-[var(--cobalt)] hover:text-white font-pixel text-xs font-bold inline-flex items-center gap-1 transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>SỬA HỒ SƠ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="px-2.5 py-1.5 border-2 border-[var(--crimson)] text-[var(--crimson)] hover:bg-[var(--crimson)] hover:text-white font-pixel text-xs font-bold inline-flex items-center gap-1 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>XÓA</span>
                      </button>
                    </>
                  )}
                </div>

                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTriggerGuideDocLink}
                    aria-expanded={activeLinkPanel === 'guideDoc'}
                    className="px-3.5 py-2 bg-[#002BFF] text-white border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] hover:bg-[#1D4ED8] font-pixel text-xs sm:text-[13px] font-bold transition-colors inline-flex items-center gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>LINK GG DOC HƯỚNG DẪN</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTriggerAiStudioLink}
                    aria-expanded={activeLinkPanel === 'aiStudio'}
                    data-testid="get-ai-studio-link-btn"
                    className={`px-3.5 py-2 border-2 shadow-[3px_3px_0px_#070B19] font-pixel text-xs sm:text-[13px] font-bold transition-colors inline-flex items-center gap-1.5 ${
                      isAiStudioLinkUnlocked
                        ? 'bg-[#E11D48] text-white border-[#070B19] hover:bg-[#BE123C]'
                        : 'bg-[#070B19] text-[#FF85A1] border-[#E11D48] hover:bg-[#1E293B]'
                    }`}
                  >
                    {!isAiStudioLinkUnlocked ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : copiedType === 'aiStudio' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {!isAiStudioLinkUnlocked
                        ? 'KHÓA LINK · BẤM THÍCH ĐỂ MỞ'
                        : copiedType === 'aiStudio'
                          ? 'ĐÃ LẤY LINK AI STUDIO'
                          : 'LẤY LINK GG AI STUDIO'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Frequency Stabilization Module (Like · Save · Comment -> Unlock Link) */}
          <div ref={stabilizationRef}>
            <FrequencyStabilizationPanel
              user={user}
              isOwner={isOwner}
              profile={passerbyProfile}
              stabilization={stabilization}
              likeCount={likeCount}
              comments={comments}
              highlightLockNotice={highlightLockNotice}
              onSignIn={onSignInPasserby}
              onOpenProfile={onOpenPasserbyProfile}
              onToggleLike={handleToggleLike}
              onToggleSave={handleToggleSave}
              onSubmitComment={handleSubmitComment}
              onDeleteComment={handleDeleteComment}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
