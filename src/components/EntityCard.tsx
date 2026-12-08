import React from 'react';
import { Bookmark, Heart, Loader2, Moon, Pencil, Radio, Video } from 'lucide-react';
import type { Entity } from '../types';
import {
  computeFrequencyStabilityMetric,
  formatAnomalyLabel,
  formatModeShortBadge,
  isDreamweaverEntity,
} from '../utils/archiveLogic';
import { EntityArtwork } from './EntityArtwork';

const STABILITY_WIDTH_CLASSES: Record<number, string> = {
  0: 'w-0',
  1: 'w-[10%]',
  2: 'w-[20%]',
  3: 'w-[30%]',
  4: 'w-[40%]',
  5: 'w-[50%]',
  6: 'w-[60%]',
  7: 'w-[70%]',
  8: 'w-[80%]',
  9: 'w-[90%]',
  10: 'w-full',
};

interface EntityCardProps {
  entity: Entity;
  onSelect: (entity: Entity) => void;
  onTagClick: (tag: string) => void;
  isOwner?: boolean;
  isSaved?: boolean;
  likeCount?: number;
  hasLiked?: boolean;
  isLiking?: boolean;
  onToggleLike?: (entity: Entity) => void;
  onEdit?: (entity: Entity) => void;
  isRevealed?: boolean;
}

export const EntityCard: React.FC<EntityCardProps> = ({
  entity,
  onSelect,
  onTagClick,
  isOwner = false,
  isSaved = false,
  likeCount = 0,
  hasLiked = false,
  isLiking = false,
  onToggleLike,
  onEdit,
  isRevealed = false,
}) => {
  const isLiminal = entity.mode === 'LIMINAL // OPW';
  const isContaminated = entity.mode === 'CONTAMINATED // 18+';
  const isDreamweaverOnly = isDreamweaverEntity(entity);
  const stability = computeFrequencyStabilityMetric({ likeCount, hasLiked });
  const stabilityWidthClass = STABILITY_WIDTH_CLASSES[stability.filledSegments] ?? 'w-0';

  return (
    <article
      className={`group relative retro-box flex flex-col overflow-hidden transition-all duration-150 hover:-translate-x-[3px] hover:-translate-y-[3px] ${
        isRevealed ? 'entity-card-revealed ' : ''
      }${
        isContaminated || isLiminal
          ? 'hover:shadow-[6px_6px_0px_var(--crimson)]'
          : 'hover:shadow-[6px_6px_0px_var(--cobalt)]'
      }`}
    >
      {/* Card Topbar matching attached prototype (.card-topbar) */}
      <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 border-b-2 border-[var(--border)] bg-[var(--bg-sub)] font-tech text-[10px]">
        <span className="font-bold text-[var(--cobalt)] truncate">{entity.id}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {isOwner && onEdit && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(entity);
              }}
              aria-label={`Chỉnh sửa hồ sơ ${entity.name}`}
              title="Chỉnh sửa hồ sơ"
              className="px-1.5 py-0.5 bg-[#002BFF] text-white font-bold inline-flex items-center gap-1 hover:bg-[#E11D48] transition-colors"
            >
              <Pencil className="w-2.5 h-2.5" />
              <span>Sửa</span>
            </button>
          )}
          {isSaved && (
            <span
              title="Hồ sơ đã lưu trong tủ Người Sang Đường"
              className="px-1.5 py-0.5 bg-[#002BFF]/12 text-[var(--cobalt)] border border-[var(--cobalt)] font-bold inline-flex items-center gap-0.5"
            >
              <Bookmark className="w-2.5 h-2.5 fill-current" />
              <span>ĐÃ LƯU</span>
            </span>
          )}
          <span className="text-[var(--text-muted)] tabular-nums">
            ĐỒNG BỘ {entity.syncRate}%
          </span>
        </div>
      </div>

      {/* Frequency Stability Progress Bar (Top of Card) */}
      <div
        data-testid="entity-stability-strip"
        title={`Độ ổn định tần số: ${stability.percent}% · ${stability.tierLabel} (${stability.likeCount} lượt thích)`}
        className="px-2.5 py-1.5 border-b-2 border-[var(--border)] bg-[var(--bg-surface)] space-y-1"
      >
        <div className="flex items-center justify-between gap-1.5 font-tech text-[10px]">
          <span className="inline-flex items-center gap-1 min-w-0 font-bold text-[var(--text-main)]">
            <Radio
              className={`w-3 h-3 shrink-0 ${
                stability.tier === 'peak' || stability.tier === 'stable'
                  ? 'text-[var(--cobalt)]'
                  : 'text-[var(--crimson)]'
              }`}
            />
            <span className="truncate">ỔN ĐỊNH TẦN SỐ</span>
          </span>

          <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
            <span
              className={`font-bold ${
                stability.tier === 'peak' || stability.tier === 'stable'
                  ? 'text-[var(--cobalt)]'
                  : stability.tier === 'unstable'
                    ? 'text-[var(--text-muted)]'
                    : 'text-[var(--crimson)]'
              }`}
            >
              {stability.percent}%
            </span>

            {onToggleLike ? (
              <button
                type="button"
                disabled={isLiking}
                aria-pressed={stability.hasLiked}
                aria-label={
                  stability.hasLiked
                    ? `Bỏ thích tần số ${entity.name} (${stability.likeCount} lượt thích)`
                    : `Bấm thích để ổn định tần số ${entity.name} (${stability.likeCount} lượt thích)`
                }
                title={
                  stability.hasLiked
                    ? 'Bạn đã bấm thích ổn định tần số này · Nhấn để bỏ thích'
                    : 'Bấm thích để tăng độ ổn định tần số (+10% mỗi lượt thích)'
                }
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLike(entity);
                }}
                className={`px-1.5 py-0.5 border font-bold inline-flex items-center gap-1 transition-colors disabled:opacity-60 ${
                  stability.hasLiked
                    ? 'bg-[#E11D48] text-white border-[#070B19]'
                    : 'bg-[var(--bg-sub)] text-[var(--text-main)] border-[var(--border)] hover:border-[#E11D48] hover:text-[#E11D48]'
                }`}
              >
                {isLiking ? (
                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                ) : (
                  <Heart
                    className={`w-2.5 h-2.5 ${
                      stability.hasLiked ? 'fill-white text-white' : 'text-[var(--crimson)]'
                    }`}
                  />
                )}
                <span>{stability.likeCount}</span>
              </button>
            ) : (
              <span className="px-1.5 py-0.5 border border-[var(--border)] bg-[var(--bg-sub)] text-[var(--text-main)] font-bold inline-flex items-center gap-1">
                <Heart
                  className={`w-2.5 h-2.5 ${
                    stability.hasLiked ? 'fill-[#E11D48] text-[#E11D48]' : 'text-[var(--crimson)]'
                  }`}
                />
                <span>{stability.likeCount}</span>
              </span>
            )}
          </div>
        </div>

        <div
          role="progressbar"
          aria-label={`Độ ổn định tần số của ${entity.name}`}
          aria-valuenow={stability.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuetext={`${stability.percent}% · ${stability.tierLabel} (${stability.likeCount} lượt thích)`}
          className="relative h-2 w-full border border-[var(--border)] bg-[var(--bg-sub)] overflow-hidden"
        >
          <div
            className={`h-full transition-all duration-300 ${stabilityWidthClass} ${
              isContaminated
                ? 'bg-gradient-to-r from-[#E11D48] to-[#FB7185]'
                : stability.tier === 'peak'
                  ? 'bg-gradient-to-r from-[#002BFF] to-[#38BDF8]'
                  : stability.tier === 'stable'
                    ? 'bg-[#002BFF] dark:bg-[#38BDF8]'
                    : 'bg-[#E11D48]'
            }`}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 grid grid-cols-10"
          >
            {Array.from({ length: 10 }).map((_, idx) => (
              <span
                key={idx}
                className={
                  idx < 9
                    ? 'border-r border-[var(--border)]/35 dark:border-[#070B19]/55'
                    : ''
                }
              />
            ))}
          </div>
        </div>
      </div>

      {/* Main Clickable Portrait & Summary */}
      <button
        type="button"
        onClick={() => onSelect(entity)}
        className="text-left flex-1 flex flex-col focus-visible:outline-2 focus-visible:outline-[#E11D48]"
        aria-label={`Mở hồ sơ nhân vật ${entity.name}`}
      >
        {/* Artwork (.card-art) with Resting Cobalt Filter + Hover Static Glitch Layers */}
        <div className="relative aspect-[4/4.2] w-full bg-[#070B19] border-b-2 border-[var(--border)] overflow-hidden">
          <EntityArtwork
            avatarUrl={entity.avatarUrl}
            svgArtVariant={entity.svgArtVariant}
            name={entity.name}
            entityId={entity.id}
            posX={entity.avatarPosX}
            posY={entity.avatarPosY}
            scale={entity.avatarScale}
            fit={entity.avatarFit}
            className="w-full h-full"
          />

          {/* Subtle Calmed Scanline Veil (active on card hover) */}
          <div aria-hidden="true" className="entity-glitch-static absolute inset-0 z-10" />
          <div aria-hidden="true" className="entity-glitch-scanbeam absolute inset-x-0 top-0 h-1/4 z-10" />

          {/* Top-left Mode Badge (.card-mode-badge) */}
          <span
            className="absolute top-2 left-2 z-20 px-2 py-0.5 font-pixel-block text-[11px] border shadow-[2px_2px_0px_#070B19]"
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

          {/* Dreamweaver-Exclusive Access Badge */}
          {isDreamweaverOnly && (
            <span
              data-testid="dreamweaver-card-badge"
              title="Hồ sơ chế độ Kẻ Dệt Mộng — Chỉ tài khoản Kẻ Dệt Mộng mới nhìn thấy"
              className="absolute bottom-2 left-2 z-20 px-1.5 py-0.5 bg-[#1E103C]/95 text-[#DDD6FE] border border-[#A78BFA] font-pixel text-[11px] inline-flex items-center gap-1 shadow-[2px_2px_0px_#070B19]"
            >
              <Moon className="w-2.5 h-2.5 text-[#C4B5FD]" />
              <span>KẺ DỆT MỘNG</span>
            </span>
          )}

          {entity.videoUrl && (
            <span className="absolute top-2 right-2 z-20 px-1.5 py-0.5 bg-[#070B19]/90 text-[#38BDF8] border border-[#38BDF8] font-tech text-[9px] font-bold inline-flex items-center gap-1">
              <Video className="w-2.5 h-2.5" />
              <span>ĐỘNG ẢNH</span>
            </span>
          )}

          {/* Bottom-right Anomaly Class Badge (.card-class-badge) */}
          <span className="absolute bottom-2 right-2 z-20 px-1.5 py-0.5 font-pixel text-[11px] bg-[#070B19]/92 text-[#38BDF8] border border-[#38BDF8]">
            CẤP {formatAnomalyLabel(entity.anomalyClass).toUpperCase()}
          </span>
        </div>

        {/* Body (.card-body) */}
        <div className="p-3.5 pb-2.5 flex-1 flex flex-col justify-between bg-[var(--bg-surface)]">
          <div>
            <h3 className="font-pixel-block text-[15px] leading-snug text-[var(--text-main)] group-hover:text-[var(--cobalt)] transition-colors mb-1.5">
              {entity.name}
            </h3>
            <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
              {entity.tagline}
            </p>
          </div>
        </div>
      </button>

      {/* Tags & Footer inside card-body matching prototype */}
      <div className="px-3.5 pb-3 pt-1 bg-[var(--bg-surface)] space-y-2.5">
        <div className="flex flex-wrap gap-1">
          {entity.tags.slice(0, 3).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTagClick(tag);
              }}
              className="px-1.5 py-0.5 font-tech text-[10px] bg-[var(--bg-sub)] text-[var(--cobalt)] border border-[#002BFF]/35 dark:border-[#38BDF8]/40 hover:border-[var(--crimson)] hover:text-[var(--crimson)] transition-colors whitespace-nowrap"
            >
              {tag}
            </button>
          ))}
          {entity.tags.length > 3 && (
            <span className="px-1.5 py-0.5 font-tech text-[10px] text-[var(--text-muted)]">
              +{entity.tags.length - 3}
            </span>
          )}
        </div>

        <div className="pt-2 border-t border-dashed border-[#002BFF]/30 dark:border-[#38BDF8]/30 flex items-center justify-between font-tech text-[10px] text-[var(--text-muted)]">
          <span className="truncate">{entity.author}</span>
          <button
            type="button"
            onClick={() => onSelect(entity)}
            className="font-bold text-[var(--crimson)] hover:underline shrink-0"
          >
            XEM HỒ SƠ →
          </button>
        </div>
      </div>
    </article>
  );
};

export const EmptyArchiveState: React.FC<{ onReset: () => void }> = ({ onReset }) => (
  <div className="retro-box py-10 px-5 text-center my-5">
    <div className="font-pixel text-2xl sm:text-3xl font-bold text-[var(--crimson)] mb-2">
      ERR 404 // MẤT TÍN HIỆU
    </div>
    <p className="font-tech text-xs sm:text-[13px] text-[var(--text-muted)] mb-4 max-w-md mx-auto">
      Không tìm thấy Tần Số Đơn hay Vùng Nhiễu Sóng nào trùng khớp dưới chân cột điện số 00.
    </p>
    <button
      type="button"
      onClick={onReset}
      className="px-4 py-2 bg-[#002BFF] text-white font-pixel text-xs font-bold border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] hover:bg-[#1D4ED8] transition-colors"
    >
      ĐẶT LẠI TẦN SỐ
    </button>
  </div>
);
