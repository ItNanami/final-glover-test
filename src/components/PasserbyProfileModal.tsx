import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ExternalLink,
  Loader2,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  DreamweaverRequestStatus,
  Entity,
  PasserbyProfile,
  PasserbyProfileDraft,
  SavedEntityRecord,
} from '../types';
import {
  DEFAULT_PASSERBY_TITLES,
  formatDreamweaverRequestStatusLabel,
  normalizeCallsign,
  sanitizeDisplayImageUrl,
  validatePasserbyProfileDraft,
} from '../utils/archiveLogic';
import { compressImageFileToDataUrl, estimateDataUrlKb } from '../utils/imageUpload';

const PASSERBY_AVATAR_PRESETS: Array<{ label: string; url: string }> = [
  {
    label: 'Nét Lam Lục Dực',
    url: '/src/assets/images/original_seraph_klein_lineart_1796485223900.jpg',
  },
  {
    label: 'Bản Khắc Đồng Tử',
    url: '/src/assets/images/original_riso_ink_ophanim_1796485223419.jpg',
  },
  {
    label: 'Đình Lưu Số 0',
    url: '/src/assets/images/liminal_bus_stop_zero_1796480211427.jpg',
  },
  {
    label: 'Thập Nhị Kính',
    url: '/src/assets/images/twelve_eyed_sign_warden_1796480210911.jpg',
  },
];

interface PasserbyProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  isOwner: boolean;
  isDreamweaver?: boolean;
  dreamweaverRequestStatus?: DreamweaverRequestStatus;
  profile: PasserbyProfile | null;
  savedRecords: SavedEntityRecord[];
  entities: Entity[];
  initialTab?: 'profile' | 'saved';
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (draft: PasserbyProfileDraft) => Promise<void>;
  onOpenEntity: (entity: Entity) => void;
  onRemoveSaved: (entity: Entity) => Promise<void>;
  onOpenDreamweaverRequest?: () => void;
}

export const PasserbyProfileModal: React.FC<PasserbyProfileModalProps> = ({
  isOpen,
  onClose,
  user,
  isOwner,
  isDreamweaver = false,
  dreamweaverRequestStatus = 'none',
  profile,
  savedRecords,
  entities,
  initialTab = 'profile',
  onSignIn,
  onSignOut,
  onSaveProfile,
  onOpenEntity,
  onRemoveSaved,
  onOpenDreamweaverRequest,
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'saved'>(initialTab);
  const [draft, setDraft] = useState<PasserbyProfileDraft>({
    displayName: '',
    callsign: '@nguoi_sang_duong',
    title: DEFAULT_PASSERBY_TITLES[0],
    bio: '',
    avatarUrl: '',
    favoriteFrequency: '04:44 AM · Cột Điện 00',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isBusy, setIsBusy] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadInfo, setUploadInfo] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setErrors({});
    setStatusMsg(null);
    setErrorMsg(null);
    setUploadError(null);
    setUploadInfo(null);
    if (profile) {
      setDraft({
        displayName: profile.displayName,
        callsign: profile.callsign,
        title: profile.title || '',
        bio: profile.bio || '',
        avatarUrl: profile.avatarUrl || '',
        favoriteFrequency: profile.favoriteFrequency || '',
      });
    }
  }, [isOpen, initialTab, profile]);

  useEffect(() => {
    setAvatarBroken(false);
  }, [draft.avatarUrl]);

  if (!isOpen) return null;

  const previewAvatarUrl = sanitizeDisplayImageUrl(draft.avatarUrl);
  const initials = (draft.displayName.trim() || 'NS').slice(0, 2).toUpperCase();

  const handleSignIn = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    try {
      await onSignIn();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể đăng nhập bằng Google lúc này.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAvatar(true);
    setUploadError(null);
    setUploadInfo(null);
    try {
      const result = await compressImageFileToDataUrl(file, {
        maxWidth: 320,
        maxHeight: 320,
        maxChars: 60000,
      });
      setDraft((prev) => ({ ...prev, avatarUrl: result.dataUrl }));
      setUploadInfo(`Đã nén ảnh đại diện (${result.kb} KB · ${result.width}×${result.height}).`);
      setErrors((prev) => {
        if (!prev.avatarUrl) return prev;
        const next = { ...prev };
        delete next.avatarUrl;
        return next;
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Không thể xử lý ảnh đại diện.');
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const normalizedDraft: PasserbyProfileDraft = {
      ...draft,
      displayName: draft.displayName.trim(),
      callsign: normalizeCallsign(draft.callsign, `passerby_${user.uid.slice(0, 4)}`),
      title: draft.title?.trim() || '',
      bio: draft.bio?.trim() || '',
      favoriteFrequency: draft.favoriteFrequency?.trim() || '',
      avatarUrl: draft.avatarUrl?.trim() || '',
    };

    const validation = validatePasserbyProfileDraft(normalizedDraft);
    if (!validation.valid) {
      setErrors(validation.errors);
      setErrorMsg('Vui lòng kiểm tra lại các trường bị báo lỗi bên dưới.');
      return;
    }

    setErrors({});
    setIsBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onSaveProfile(normalizedDraft);
      setDraft(normalizedDraft);
      setStatusMsg('Đã lưu Hồ Sơ Người Sang Đường lên đám mây.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể lưu hồ sơ Người Sang Đường.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-[#040712]/84 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="passerby-profile-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="retro-box w-full max-w-[760px] max-h-[92vh] flex flex-col overflow-hidden">
        {/* Titlebar */}
        <div className="retro-titlebar shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <UserIcon className="w-4 h-4 shrink-0" />
            <h2
              id="passerby-profile-title"
              className="font-pixel text-sm sm:text-base font-bold truncate"
            >
              HỒ_SƠ_NGƯỜI_SANG_ĐƯỜNG.SYS
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ hồ sơ Người Sang Đường"
            className="w-6 h-6 bg-white text-[#002BFF] border border-[#070B19] font-black text-base leading-none flex items-center justify-center hover:bg-[#E11D48] hover:text-white transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 bg-[var(--bg-surface)] text-[var(--text-main)] space-y-4">
          {!user ? (
            <div className="p-5 border-2 border-[var(--border)] bg-[var(--bg-sub)] space-y-4">
              <div className="space-y-1.5">
                <div className="font-tech text-[11px] font-bold text-[var(--cobalt)]">
                  ✦ ĐỊNH DANH NGƯỜI SANG ĐƯỜNG (PASSERBY // 通行人)
                </div>
                <h3 className="font-pixel-block text-lg sm:text-xl text-[var(--text-main)]">
                  Đăng nhập Google để tạo Hồ Sơ &amp; Ổn Định Tần Số
                </h3>
                <p className="text-xs sm:text-[13px] text-[var(--text-muted)] leading-relaxed">
                  Khi đăng nhập tài khoản Người Sang Đường, bạn có thể tùy chỉnh biệt danh, mã gọi, ảnh đại diện, danh hiệu cá nhân, lưu trữ tủ hồ sơ nhân vật yêu thích, bình luận và <strong>Bấm Thích (Ổn Định Tần Số)</strong> để mở khóa <strong>Lấy Link GG AI Studio</strong> trên từng nhân vật.
                </p>
              </div>

              {errorMsg && (
                <p className="p-2.5 border border-[#E11D48] bg-rose-50 dark:bg-rose-950/40 text-xs text-[#E11D48]">
                  {errorMsg}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleSignIn}
                  className="px-4 py-2.5 bg-[#002BFF] text-white border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] hover:bg-[#1D4ED8] disabled:opacity-60 font-pixel text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors"
                >
                  {isBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  <span>ĐĂNG NHẬP GOOGLE (NGƯỜI SANG ĐƯỜNG)</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Account Bar + Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-dashed border-[var(--border)]">
                <div className="inline-flex border-2 border-[var(--border)] bg-[var(--bg-sub)]">
                  <button
                    type="button"
                    onClick={() => setActiveTab('profile')}
                    className={`px-3 py-1.5 font-pixel text-xs font-bold transition-colors ${
                      activeTab === 'profile'
                        ? 'bg-[#002BFF] text-white'
                        : 'text-[var(--text-main)] hover:text-[var(--cobalt)]'
                    }`}
                  >
                    SỬA HỒ SƠ CÁ NHÂN
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('saved')}
                    className={`px-3 py-1.5 font-pixel text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                      activeTab === 'saved'
                        ? 'bg-[#E11D48] text-white'
                        : 'text-[var(--text-main)] hover:text-[var(--crimson)]'
                    }`}
                  >
                    <Bookmark className="w-3 h-3" />
                    <span>HỒ SƠ ĐÃ LƯU ({savedRecords.length})</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    await onSignOut();
                    onClose();
                  }}
                  className="px-2.5 py-1.5 border border-[var(--border)] bg-[var(--bg-sub)] text-[var(--text-muted)] hover:border-[var(--crimson)] hover:text-[var(--crimson)] font-tech text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng Xuất</span>
                </button>
              </div>

              {activeTab === 'profile' ? (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Live Passerby ID Card Preview */}
                  <div className="p-3.5 border-2 border-[var(--cobalt)] bg-[var(--bg-sub)] flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
                    <div className="w-16 h-16 shrink-0 border-2 border-[var(--border)] bg-[#070B19] overflow-hidden flex items-center justify-center">
                      {previewAvatarUrl && !avatarBroken ? (
                        <img
                          src={previewAvatarUrl}
                          alt={`Ảnh đại diện của ${draft.displayName || 'Người Sang Đường'}`}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarBroken(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-pixel-block text-lg text-[#38BDF8]">{initials}</span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-pixel-block text-base text-[var(--text-main)] truncate">
                          {draft.displayName.trim() || 'Người Sang Đường'}
                        </span>
                        <span className="font-tech text-[11px] text-[var(--cobalt)] font-bold">
                          {normalizeCallsign(draft.callsign || '@passerby')}
                        </span>
                        {isOwner && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#E11D48] text-white font-tech text-[10px] font-bold">
                            <ShieldCheck className="w-3 h-3" />
                            CHỦ QUÁN
                          </span>
                        )}
                        {(isDreamweaver || isOwner) && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#5B21B6] text-white font-tech text-[10px] font-bold">
                            <Moon className="w-3 h-3" />
                            KẺ DỆT MỘNG
                          </span>
                        )}
                      </div>
                      <div className="font-tech text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-1.5">
                        <span>{draft.title?.trim() || 'Người Sang Đường 04:44'}</span>
                        {draft.favoriteFrequency?.trim() && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[var(--cobalt)]">{draft.favoriteFrequency.trim()}</span>
                          </>
                        )}
                      </div>
                      {draft.bio?.trim() && (
                        <p className="text-xs text-[var(--text-main)] leading-relaxed line-clamp-2">
                          {draft.bio.trim()}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Dreamweaver Access Request Shortcut for non-Dreamweaver signed-in users */}
                  {!isOwner && !isDreamweaver && onOpenDreamweaverRequest && (
                    <div className="p-3 border-2 border-[#6D28D9] bg-[#F5F3FF] dark:bg-[#140B2E] flex flex-wrap items-center justify-between gap-2.5">
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-tech text-[10px] font-bold text-[#5B21B6] dark:text-[#DDD6FE] flex items-center gap-1.5">
                          <Moon className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatDreamweaverRequestStatusLabel(dreamweaverRequestStatus, false)}</span>
                        </div>
                        <p className="text-[11px] text-slate-700 dark:text-slate-300">
                          Muốn xem các hồ sơ giới hạn ở chế độ Kẻ Dệt Mộng? Gửi yêu cầu để Chủ Quán xét duyệt.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDreamweaverRequest();
                        }}
                        className="px-3 py-1.5 bg-[#5B21B6] hover:bg-[#4C1D95] text-white border border-[#070B19] font-pixel text-[11px] font-bold whitespace-nowrap transition-colors"
                      >
                        {dreamweaverRequestStatus === 'pending'
                          ? 'Xem Yêu Cầu Đang Chờ'
                          : dreamweaverRequestStatus === 'rejected'
                            ? 'Gửi Lại Yêu Cầu'
                            : 'Xin Quyền Kẻ Dệt Mộng'}
                      </button>
                    </div>
                  )}

                  {/* Display Name & Callsign */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label
                          htmlFor="passerby-display-name"
                          className="font-sans text-xs font-bold"
                        >
                          Tên Hiển Thị (Biệt Danh) *
                        </label>
                        <span className="font-tech text-[10px] text-[var(--text-muted)] tabular-nums">
                          {draft.displayName.length}/50
                        </span>
                      </div>
                      <input
                        id="passerby-display-name"
                        type="text"
                        maxLength={50}
                        value={draft.displayName}
                        onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                        placeholder="Ví dụ: Hạ Vũ, Khách Bộ Hành 04..."
                        className="w-full px-3 py-2 text-sm bg-[var(--bg-sub)] border-2 border-[var(--border)] text-[var(--text-main)] focus:border-[var(--crimson)] focus:outline-none"
                      />
                      {errors.displayName && (
                        <p className="mt-1 text-xs text-[#E11D48]">{errors.displayName}</p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="passerby-callsign" className="font-sans text-xs font-bold">
                          Mã Tín Hiệu (Callsign) *
                        </label>
                        <span className="font-tech text-[10px] text-[var(--text-muted)] tabular-nums">
                          {draft.callsign.length}/32
                        </span>
                      </div>
                      <input
                        id="passerby-callsign"
                        type="text"
                        maxLength={32}
                        value={draft.callsign}
                        onChange={(e) => setDraft({ ...draft, callsign: e.target.value })}
                        onBlur={() =>
                          setDraft((prev) => ({
                            ...prev,
                            callsign: normalizeCallsign(
                              prev.callsign,
                              `passerby_${user.uid.slice(0, 4)}`
                            ),
                          }))
                        }
                        placeholder="@nguoi_sang_duong"
                        className="w-full px-3 py-2 font-tech text-xs bg-[var(--bg-sub)] border-2 border-[var(--border)] text-[var(--text-main)] focus:border-[var(--crimson)] focus:outline-none"
                      />
                      {errors.callsign && (
                        <p className="mt-1 text-xs text-[#E11D48]">{errors.callsign}</p>
                      )}
                    </div>
                  </div>

                  {/* Title & Favorite Frequency */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="passerby-title" className="font-sans text-xs font-bold">
                          Danh Hiệu Người Sang Đường
                        </label>
                        <span className="font-tech text-[10px] text-[var(--text-muted)] tabular-nums">
                          {(draft.title || '').length}/60
                        </span>
                      </div>
                      <input
                        id="passerby-title"
                        type="text"
                        maxLength={60}
                        value={draft.title || ''}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                        placeholder="Người Sang Đường 04:44"
                        className="w-full px-3 py-2 text-sm bg-[var(--bg-sub)] border-2 border-[var(--border)] text-[var(--text-main)] focus:border-[var(--crimson)] focus:outline-none"
                      />
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {DEFAULT_PASSERBY_TITLES.map((presetTitle) => (
                          <button
                            key={presetTitle}
                            type="button"
                            onClick={() => setDraft({ ...draft, title: presetTitle })}
                            className="px-1.5 py-0.5 font-tech text-[10px] border border-[var(--border)] bg-[var(--bg-sub)] hover:border-[var(--cobalt)] hover:text-[var(--cobalt)] transition-colors"
                          >
                            {presetTitle}
                          </button>
                        ))}
                      </div>
                      {errors.title && (
                        <p className="mt-1 text-xs text-[#E11D48]">{errors.title}</p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="passerby-freq" className="font-sans text-xs font-bold">
                          Tần Số Yêu Thích
                        </label>
                        <span className="font-tech text-[10px] text-[var(--text-muted)] tabular-nums">
                          {(draft.favoriteFrequency || '').length}/40
                        </span>
                      </div>
                      <input
                        id="passerby-freq"
                        type="text"
                        maxLength={40}
                        value={draft.favoriteFrequency || ''}
                        onChange={(e) => setDraft({ ...draft, favoriteFrequency: e.target.value })}
                        placeholder="04:44 AM · Cột Điện 00"
                        className="w-full px-3 py-2 font-tech text-xs bg-[var(--bg-sub)] border-2 border-[var(--border)] text-[var(--text-main)] focus:border-[var(--crimson)] focus:outline-none"
                      />
                      {errors.favoriteFrequency && (
                        <p className="mt-1 text-xs text-[#E11D48]">{errors.favoriteFrequency}</p>
                      )}
                    </div>
                  </div>

                  {/* Bio */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="passerby-bio" className="font-sans text-xs font-bold">
                        Tiểu Sử / Ghi Chú Tín Hiệu
                      </label>
                      <span className="font-tech text-[10px] text-[var(--text-muted)] tabular-nums">
                        {(draft.bio || '').length}/240
                      </span>
                    </div>
                    <textarea
                      id="passerby-bio"
                      rows={2}
                      maxLength={240}
                      value={draft.bio || ''}
                      onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                      placeholder="Vài dòng tự giới thiệu hoặc tần số nhân vật bạn hay ghé thăm..."
                      className="w-full p-2.5 text-sm bg-[var(--bg-sub)] border-2 border-[var(--border)] text-[var(--text-main)] focus:border-[var(--crimson)] focus:outline-none"
                    />
                    {errors.bio && <p className="mt-1 text-xs text-[#E11D48]">{errors.bio}</p>}
                  </div>

                  {/* Avatar Controls */}
                  <div className="p-3 border border-[var(--border)] bg-[var(--bg-sub)] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="passerby-avatar-url" className="font-sans text-xs font-bold">
                        Ảnh Đại Diện (Tải từ máy, dán link https:// hoặc chọn tranh mẫu)
                      </label>
                      {draft.avatarUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setDraft({ ...draft, avatarUrl: '' });
                            setUploadInfo(null);
                            setUploadError(null);
                          }}
                          className="font-tech text-[10px] text-[var(--crimson)] hover:underline inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Gỡ ảnh</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        id="passerby-avatar-url"
                        type="text"
                        value={draft.avatarUrl?.startsWith('data:') ? '' : draft.avatarUrl || ''}
                        onChange={(e) => {
                          setDraft({ ...draft, avatarUrl: e.target.value });
                          setUploadInfo(null);
                          setUploadError(null);
                        }}
                        placeholder={
                          draft.avatarUrl?.startsWith('data:')
                            ? 'Đang dùng ảnh tải từ máy (dán URL để thay thế)'
                            : 'https://...'
                        }
                        className="sm:col-span-7 px-3 py-2 font-tech text-xs bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--text-main)]"
                      />

                      <button
                        type="button"
                        disabled={isUploadingAvatar}
                        onClick={() => fileInputRef.current?.click()}
                        className="sm:col-span-5 py-2 px-3 border-2 border-dashed border-[var(--cobalt)] text-[var(--cobalt)] bg-[var(--bg-surface)] font-sans text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#002BFF]/5 disabled:opacity-60 transition-colors"
                      >
                        {isUploadingAvatar ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Đang nén ảnh...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-3.5 h-3.5" />
                            <span>Tải Ảnh Từ Máy</span>
                          </>
                        )}
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleAvatarUpload}
                        className="hidden"
                      />
                    </div>

                    {uploadError && <p className="text-xs text-[#E11D48]">{uploadError}</p>}
                    {errors.avatarUrl && <p className="text-xs text-[#E11D48]">{errors.avatarUrl}</p>}
                    {draft.avatarUrl?.startsWith('data:image/') && (
                      <div className="text-[11px] text-[var(--cobalt)] font-tech flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {uploadInfo ||
                            `Đang dùng ảnh đại diện tải từ máy (${estimateDataUrlKb(draft.avatarUrl)} KB).`}
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                      {PASSERBY_AVATAR_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setDraft({ ...draft, avatarUrl: preset.url });
                            setUploadInfo(null);
                            setUploadError(null);
                          }}
                          className="px-2 py-1 text-left font-tech text-[10px] border border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--cobalt)] truncate"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {statusMsg && (
                    <div className="p-2.5 border-2 border-[#002BFF] bg-blue-50 dark:bg-blue-950/40 text-xs text-[#002BFF] dark:text-[#93C5FD] flex items-center gap-1.5 font-sans font-semibold">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{statusMsg}</span>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="p-2.5 border-2 border-[#E11D48] bg-rose-50 dark:bg-rose-950/40 text-xs text-[#E11D48] font-sans">
                      {errorMsg}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-dashed border-[var(--border)]">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-3.5 py-2 border-2 border-[var(--border)] bg-[var(--bg-sub)] font-pixel text-xs font-bold hover:border-[var(--crimson)]"
                    >
                      ĐÓNG
                    </button>
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="px-4 py-2 bg-[#002BFF] text-white border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] hover:bg-[#1D4ED8] disabled:opacity-60 font-pixel text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>LƯU HỒ SƠ NGƯỜI SANG ĐƯỜNG</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3">
                  {savedRecords.length === 0 ? (
                    <div className="p-6 border-2 border-dashed border-[var(--border)] bg-[var(--bg-sub)] text-center space-y-2">
                      <div className="font-pixel text-base font-bold text-[var(--cobalt)]">
                        CHƯA CÓ HỒ SƠ NÀO ĐƯỢC LƯU
                      </div>
                      <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
                        Mở bất kỳ hồ sơ nhân vật nào và bấm <strong>Lưu Hồ Sơ</strong> trong mục Ổn Định Tần Số để ghim nhân vật vào tủ lưu trữ cá nhân của bạn.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {savedRecords.map((rec) => {
                        const matchedEntity = entities.find(
                          (ent) => ent.id.toUpperCase() === rec.entityDisplayId.toUpperCase()
                        );
                        return (
                          <div
                            key={rec.entityDocId}
                            className="p-3 border-2 border-[var(--border)] bg-[var(--bg-sub)] flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 font-tech text-[10px] text-[var(--cobalt)] font-bold">
                                <span>{rec.entityDisplayId}</span>
                                <span aria-hidden="true">·</span>
                                <span className="text-[var(--text-muted)] font-normal">
                                  Đã lưu {new Date(rec.createdAt).toLocaleDateString('vi-VN')}
                                </span>
                              </div>
                              <div className="font-pixel-block text-sm text-[var(--text-main)] truncate mt-0.5">
                                {matchedEntity?.name || rec.entityName}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {matchedEntity && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenEntity(matchedEntity);
                                  }}
                                  className="px-2.5 py-1.5 bg-[#002BFF] text-white border border-[#070B19] font-pixel text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#1D4ED8]"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>MỞ HỒ SƠ</span>
                                </button>
                              )}
                              {matchedEntity && (
                                <button
                                  type="button"
                                  disabled={removingId === rec.entityDocId}
                                  onClick={async () => {
                                    setRemovingId(rec.entityDocId);
                                    try {
                                      await onRemoveSaved(matchedEntity);
                                    } finally {
                                      setRemovingId(null);
                                    }
                                  }}
                                  aria-label={`Bỏ lưu ${rec.entityName}`}
                                  className="px-2 py-1.5 border border-[var(--crimson)] text-[var(--crimson)] hover:bg-[var(--crimson)] hover:text-white font-tech text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Bỏ lưu</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
