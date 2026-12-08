import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CloudUpload,
  Image as ImageIcon,
  Inbox,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Moon,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AgeVerificationRequest,
  BgmPreset,
  DreamweaverAccessRequest,
  DreamweaverGrant,
  Entity,
  RealityTheme,
  SiteConfig,
  SiteDisplaySlot,
} from '../types';
import { BGM_TRACKS } from '../utils/bgmEngine';
import {
  DEFAULT_DISPLAY_SETTINGS,
  DEFAULT_PAGE_BG_SETTINGS,
  normalizePageBgSettings,
  validateSiteLinks,
} from '../utils/archiveLogic';
import { compressImageFileToDataUrl, estimateDataUrlKb } from '../utils/imageUpload';
import { DisplayImageEditor } from './DisplayImageEditor';
import { OwnerDreamweaverManager } from './OwnerDreamweaverManager';
import { OwnerVerificationInbox } from './OwnerVerificationInbox';
import { TagManagerPanel } from './TagManagerPanel';

const SITE_DISPLAY_PRESETS: Array<{ label: string; url: string }> = [
  {
    label: 'Nét Lam Lục Dực',
    url: '/src/assets/images/original_seraph_klein_lineart_1796485223900.jpg',
  },
  {
    label: 'Chí Thiên Điện Trụ',
    url: '/src/assets/images/seraph_powerline_angel_1796480209295.jpg',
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
  {
    label: 'Ngân Dực Ga Khuya',
    url: '/src/assets/images/abandoned_station_seraph_1796480211378.jpg',
  },
];

const DEFAULT_GATE_ARTWORK_URL = '/src/assets/images/original_seraph_klein_lineart_1796485223900.jpg';

interface OwnerAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  isOwner: boolean;
  isCloudSynced: boolean;
  siteConfig: SiteConfig;
  entities: Entity[];
  availableTags: string[];
  initialDisplayTab?: SiteDisplaySlot | null;
  initialSection?: 'config' | 'inbox' | 'dreamweavers';
  ageVerifications: AgeVerificationRequest[];
  dreamweavers: DreamweaverGrant[];
  dreamweaverRequests: DreamweaverAccessRequest[];
  dreamweaverEntityCount: number;
  onSignInOwner: () => Promise<void>;
  onSignOutOwner: () => Promise<void>;
  onSaveSiteConfig: (nextConfig: SiteConfig) => Promise<void>;
  onSeedCloudArchive: () => Promise<void>;
  onOpenNewEntity: () => void;
  onAddTag: (rawTag: string) => Promise<void>;
  onRenameTag: (oldTag: string, newRawTag: string) => Promise<void>;
  onDeleteTag: (tag: string) => Promise<void>;
  onReviewVerification: (
    targetUserId: string,
    decision: 'approved' | 'rejected' | 'pending',
    ownerReply?: string
  ) => Promise<void>;
  onRedactVerificationProof: (targetUserId: string) => Promise<void>;
  onDeleteVerification: (targetUserId: string) => Promise<void>;
  onGrantDreamweaver: (input: {
    email: string;
    displayName?: string;
    note?: string;
  }) => Promise<void>;
  onToggleDreamweaverActive: (email: string, active: boolean) => Promise<void>;
  onRevokeDreamweaver: (email: string) => Promise<void>;
  onReviewDreamweaverRequest: (
    request: DreamweaverAccessRequest,
    decision: 'approved' | 'rejected',
    ownerReply?: string
  ) => Promise<void>;
  onDeleteDreamweaverRequest: (targetUserId: string) => Promise<void>;
}

export const OwnerAdminModal: React.FC<OwnerAdminModalProps> = ({
  isOpen,
  onClose,
  user,
  isOwner,
  isCloudSynced,
  siteConfig,
  entities,
  availableTags,
  initialDisplayTab,
  initialSection = 'config',
  ageVerifications,
  dreamweavers,
  dreamweaverRequests,
  dreamweaverEntityCount,
  onSignInOwner,
  onSignOutOwner,
  onSaveSiteConfig,
  onSeedCloudArchive,
  onOpenNewEntity,
  onAddTag,
  onRenameTag,
  onDeleteTag,
  onReviewVerification,
  onRedactVerificationProof,
  onDeleteVerification,
  onGrantDreamweaver,
  onToggleDreamweaverActive,
  onRevokeDreamweaver,
  onReviewDreamweaverRequest,
  onDeleteDreamweaverRequest,
}) => {
  const [draft, setDraft] = useState<SiteConfig>(siteConfig);
  const [activeSection, setActiveSection] = useState<'config' | 'inbox' | 'dreamweavers'>(
    initialSection
  );
  const [activeDisplayTab, setActiveDisplayTab] = useState<SiteDisplaySlot>('sky');
  const [linkErrors, setLinkErrors] = useState<Record<string, string>>({});
  const [isBusy, setIsBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<SiteDisplaySlot | null>(null);
  const [uploadSlotError, setUploadSlotError] = useState<
    Partial<Record<SiteDisplaySlot, string>>
  >({});
  const [uploadSlotInfo, setUploadSlotInfo] = useState<
    Partial<Record<SiteDisplaySlot, string>>
  >({});
  const skyFileInputRef = useRef<HTMLInputElement | null>(null);
  const gateFileInputRef = useRef<HTMLInputElement | null>(null);
  const heroFileInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const displayEditorSectionRef = useRef<HTMLDivElement | null>(null);

  const pendingInboxCount = ageVerifications.filter((r) => r.status === 'pending').length;
  const pendingDreamweaverRequests = dreamweaverRequests.filter(
    (r) => r.status === 'pending'
  ).length;
  const activeDreamweaverCount = dreamweavers.filter((g) => g.active).length;

  useEffect(() => {
    if (isOpen) {
      setDraft(siteConfig);
      setLinkErrors({});
      setUploadSlotError({});
      setUploadSlotInfo({});
      if (initialDisplayTab) {
        setActiveSection('config');
        setActiveDisplayTab(initialDisplayTab);
        window.setTimeout(() => {
          displayEditorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      } else {
        setActiveSection(initialSection);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialDisplayTab, initialSection]);

  useEffect(() => {
    setDraft((prev) => ({ ...prev, customTags: siteConfig.customTags }));
  }, [siteConfig.customTags]);

  const handleUploadSiteImage = async (
    slot: SiteDisplaySlot,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSlot(slot);
    setUploadSlotError((prev) => ({ ...prev, [slot]: undefined }));
    setUploadSlotInfo((prev) => ({ ...prev, [slot]: undefined }));
    try {
      const result = await compressImageFileToDataUrl(file, {
        maxWidth: slot === 'bg' ? 1600 : 1280,
        maxHeight: slot === 'bg' ? 1000 : 800,
        maxChars: 210000,
      });
      if (slot === 'sky') {
        setDraft((prev) => ({ ...prev, blueScreenSkyImageUrl: result.dataUrl }));
      } else if (slot === 'gate') {
        setDraft((prev) => ({ ...prev, gateDisplayImageUrl: result.dataUrl }));
      } else if (slot === 'hero') {
        setDraft((prev) => ({ ...prev, heroDisplayImageUrl: result.dataUrl }));
      } else {
        setDraft((prev) => ({ ...prev, pageBgImageUrl: result.dataUrl }));
      }
      setUploadSlotInfo((prev) => ({
        ...prev,
        [slot]: `Đã tải & tối ưu ảnh từ máy (${result.kb} KB · ${result.width}×${result.height}) — bấm "Lưu Cấu Hình Công Khai" để áp dụng.`,
      }));
      setLinkErrors((prev) => {
        const key =
          slot === 'sky'
            ? 'blueScreenSkyImageUrl'
            : slot === 'gate'
              ? 'gateDisplayImageUrl'
              : slot === 'hero'
                ? 'heroDisplayImageUrl'
                : 'pageBgImageUrl';
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } catch (err) {
      setUploadSlotError((prev) => ({
        ...prev,
        [slot]: err instanceof Error ? err.message : 'Không thể xử lý tệp ảnh đã chọn.',
      }));
    } finally {
      setUploadingSlot(null);
      e.target.value = '';
    }
  };

  if (!isOpen) return null;

  const handleLogin = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onSignInOwner();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể xác thực tài khoản Google.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;

    const mergedDraft: SiteConfig = {
      ...draft,
      customTags: siteConfig.customTags,
    };

    const linkCheck = validateSiteLinks(mergedDraft);
    if (!linkCheck.valid) {
      setLinkErrors(linkCheck.errors);
      setErrorMsg('Vui lòng kiểm tra lại định dạng đường dẫn https:// bên dưới.');
      return;
    }

    setLinkErrors({});
    setIsBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onSaveSiteConfig(mergedDraft);
      setStatusMsg('Đã lưu cấu hình trang web và liên kết hướng dẫn lên đám mây công khai.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể lưu cấu hình trang web.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleSeedCloud = async () => {
    if (!isOwner) return;
    setIsBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onSeedCloudArchive();
      setStatusMsg('Đã đồng bộ 8 hồ sơ gốc và cấu hình mặc định lên cơ sở dữ liệu đám mây.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Đồng bộ dữ liệu gốc thất bại.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#070B19]/80 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-portal-title"
    >
      <div className="w-full max-w-3xl bg-white dark:bg-[#080E22] border-2 border-[#070B19] dark:border-[#60A5FA] shadow-[8px_8px_0px_#002BFF] overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Window Title Bar */}
        <div className="liquid-chrome-bar flex items-center justify-between px-3.5 py-2 border-b-2 border-[#070B19] dark:border-[#60A5FA] text-white shrink-0">
          <div className="flex items-center gap-2 font-tech text-xs font-bold">
            <Lock className="w-3.5 h-3.5" />
            <span id="owner-portal-title">CỔNG QUẢN TRỊ CHỦ QUÁN · BẢO MẬT ĐỘC QUYỀN</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-0.5 bg-[#E11D48] text-white font-tech text-xs font-bold hover:opacity-90"
            aria-label="Đóng cổng quản trị chủ quán"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {!user ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-12 h-12 mx-auto border-2 border-[#002BFF] bg-[#002BFF]/10 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6 text-[#002BFF] dark:text-[#60A5FA]" />
              </div>
              <h2 className="font-pixel text-2xl font-bold text-[#070B19] dark:text-white">
                Xác Thực Chủ Sở Hữu Lưu Trữ Quán
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
                Khách lữ hành trên trang web chỉ có quyền xem, sao chép hồ sơ nhân vật và nghe nhạc nền. Quyền thêm mới, chỉnh sửa nhân vật và tùy biến giao diện được khóa bảo mật riêng cho tài khoản Chủ Quán.
              </p>

              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={handleLogin}
                  disabled={isBusy}
                  className="gsi-material-button"
                >
                  <div className="gsi-material-button-state" />
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isBusy ? 'Đang xác thực...' : 'Đăng nhập Google Chủ Quán'}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          ) : !isOwner ? (
            <div className="p-5 bg-[#F8FAFC] dark:bg-[#050814] border-2 border-[#E11D48] space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-pixel text-lg font-bold text-[#E11D48]">
                    Chế Độ Khách Lữ Hành (Chỉ Đọc)
                  </div>
                  <p className="font-tech text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Đang đăng nhập: {user.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSignOutOwner}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 font-sans text-xs font-semibold hover:border-[#E11D48] hover:text-[#E11D48] inline-flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng Xuất</span>
                </button>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                Tài khoản này không phải Chủ Sở Hữu Lưu Trữ Quán. Quyền chỉnh sửa nội dung trang web, đăng tải hoặc xóa nhân vật đã được khóa cứng trên máy chủ cơ sở dữ liệu.
              </p>
            </div>
          ) : (
            <>
              {/* Verified Owner Header & Quick Actions */}
              <div className="p-4 bg-[#F8FAFC] dark:bg-[#050814] border-2 border-[#002BFF] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#002BFF] dark:text-[#60A5FA]" />
                    <div>
                      <div className="font-pixel text-base font-bold text-[#070B19] dark:text-white">
                        Quyền Chủ Quán Đã Mở Khóa
                      </div>
                      <div className="font-tech text-[11px] text-slate-600 dark:text-slate-400">
                        {user.email} · {isCloudSynced ? 'Đang đồng bộ trực tiếp Firestore' : 'Chưa khởi tạo bản ghi gốc trên mây'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onSignOutOwner}
                    className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 font-sans text-xs font-semibold hover:border-[#E11D48] hover:text-[#E11D48] inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Khóa Lại & Đăng Xuất</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenNewEntity();
                    }}
                    className="px-3.5 py-2 bg-[#002BFF] text-white font-sans text-xs font-bold hover:bg-[#1D4ED8] inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm Nhân Vật Mới</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSeedCloud}
                    disabled={isBusy}
                    className="px-3.5 py-2 bg-[#070B19] dark:bg-[#1E3A8A] text-white font-sans text-xs font-bold hover:bg-[#002BFF] disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    <CloudUpload className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span>Đồng Bộ 8 Hồ Sơ Gốc Lên Đám Mây</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveSection('config');
                      setActiveDisplayTab('bg');
                      window.setTimeout(() => {
                        displayEditorSectionRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        });
                      }, 40);
                    }}
                    className="px-3.5 py-2 border-2 border-[#002BFF] text-[#002BFF] dark:text-[#93C5FD] bg-white dark:bg-[#080E22] font-sans text-xs font-bold hover:bg-[#002BFF] hover:text-white inline-flex items-center gap-1.5 transition-colors"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Đổi Ảnh Nền Toàn Trang</span>
                  </button>
                </div>
              </div>

              {/* Owner Top-Level Section Tabs: Verification Inbox vs Site Configuration */}
              <div className="flex flex-wrap gap-2 border-b-2 border-[#070B19] dark:border-slate-700 pb-3">
                <button
                  type="button"
                  onClick={() => setActiveSection('inbox')}
                  className={`px-3.5 py-2 font-pixel text-xs sm:text-sm font-bold border-2 inline-flex items-center gap-1.5 transition-all ${
                    activeSection === 'inbox'
                      ? 'bg-[#E11D48] text-white border-[#070B19] shadow-[3px_3px_0px_#070B19]'
                      : 'bg-white dark:bg-[#050814] text-[#070B19] dark:text-slate-200 border-[#070B19] dark:border-slate-700 hover:border-[#E11D48]'
                  }`}
                >
                  <Inbox className="w-4 h-4" />
                  <span>HÒM THƯ XÁC MINH 18+</span>
                  <span
                    className={`px-1.5 py-0.5 font-tech text-[10px] font-bold ${
                      pendingInboxCount > 0
                        ? activeSection === 'inbox'
                          ? 'bg-[#070B19] text-[#FFE4E6]'
                          : 'bg-[#E11D48] text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {pendingInboxCount} chờ
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('dreamweavers')}
                  data-testid="owner-dreamweavers-tab"
                  className={`px-3.5 py-2 font-pixel text-xs sm:text-sm font-bold border-2 inline-flex items-center gap-1.5 transition-all ${
                    activeSection === 'dreamweavers'
                      ? 'bg-[#5B21B6] text-white border-[#070B19] shadow-[3px_3px_0px_#070B19]'
                      : 'bg-white dark:bg-[#050814] text-[#070B19] dark:text-slate-200 border-[#070B19] dark:border-slate-700 hover:border-[#6D28D9]'
                  }`}
                >
                  <Moon className="w-4 h-4" />
                  <span>QUYỀN KẺ DỆT MỘNG</span>
                  {pendingDreamweaverRequests > 0 ? (
                    <span
                      className={`px-1.5 py-0.5 font-tech text-[10px] font-bold ${
                        activeSection === 'dreamweavers'
                          ? 'bg-[#E11D48] text-white'
                          : 'bg-[#E11D48] text-white'
                      }`}
                    >
                      {pendingDreamweaverRequests} chờ · {activeDreamweaverCount} hoạt động
                    </span>
                  ) : (
                    <span
                      className={`px-1.5 py-0.5 font-tech text-[10px] font-bold ${
                        activeSection === 'dreamweavers'
                          ? 'bg-[#070B19] text-[#DDD6FE]'
                          : 'bg-[#F5F3FF] dark:bg-[#1E103C] text-[#5B21B6] dark:text-[#DDD6FE]'
                      }`}
                    >
                      {activeDreamweaverCount} hoạt động
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('config')}
                  className={`px-3.5 py-2 font-pixel text-xs sm:text-sm font-bold border-2 inline-flex items-center gap-1.5 transition-all ${
                    activeSection === 'config'
                      ? 'bg-[#002BFF] text-white border-[#070B19] shadow-[3px_3px_0px_#070B19]'
                      : 'bg-white dark:bg-[#050814] text-[#070B19] dark:text-slate-200 border-[#070B19] dark:border-slate-700 hover:border-[#002BFF]'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>CẤU HÌNH, NHÃN &amp; ẢNH DISPLAY</span>
                </button>
              </div>

              {activeSection === 'inbox' ? (
                <OwnerVerificationInbox
                  requests={ageVerifications}
                  onReview={onReviewVerification}
                  onRedactProof={onRedactVerificationProof}
                  onDeleteRequest={onDeleteVerification}
                />
              ) : activeSection === 'dreamweavers' ? (
                <OwnerDreamweaverManager
                  grants={dreamweavers}
                  requests={dreamweaverRequests}
                  dreamweaverEntityCount={dreamweaverEntityCount}
                  onGrant={onGrantDreamweaver}
                  onToggleActive={onToggleDreamweaverActive}
                  onRevoke={onRevokeDreamweaver}
                  onReviewRequest={onReviewDreamweaverRequest}
                  onDeleteRequest={onDeleteDreamweaverRequest}
                />
              ) : (
                /* Site Configuration Editor */
                <form onSubmit={handleSaveConfig} className="space-y-4">
                {/* Admin Guide Google Docs & Default Google AI Studio Links */}
                <div className="p-4 border-2 border-[#002BFF] bg-[#F8FAFC] dark:bg-[#050814] space-y-3">
                  <div className="flex items-center gap-2 font-pixel text-base font-bold text-[#002BFF] dark:text-[#60A5FA]">
                    <BookOpen className="w-4 h-4 text-[#E11D48]" />
                    <span>Gắn Link Google Docs Hướng Dẫn & Google AI Studio</span>
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-guide-doc-url"
                      className="flex items-center gap-1.5 font-sans text-xs font-bold mb-1"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[#002BFF]" />
                      <span>Link Google Docs Hướng Dẫn (Do Chủ Quán Viết)</span>
                    </label>
                    <input
                      id="cfg-guide-doc-url"
                      type="url"
                      value={draft.guideDocUrl || ''}
                      onChange={(e) => setDraft({ ...draft, guideDocUrl: e.target.value })}
                      placeholder="https://docs.google.com/document/d/..."
                      className="w-full px-3 py-2 font-tech text-xs bg-white dark:bg-[#080E22] border border-slate-300 dark:border-slate-700"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Hiển thị ở nút HƯỚNG DẪN trên thanh đầu trang và trong chi tiết nhân vật để khách bấm đọc hướng dẫn.
                    </p>
                    {linkErrors.guideDocUrl && (
                      <p className="mt-1 text-xs text-[#E11D48] font-sans">{linkErrors.guideDocUrl}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-ai-studio-url"
                      className="flex items-center gap-1.5 font-sans text-xs font-bold mb-1"
                    >
                      <Link2 className="w-3.5 h-3.5 text-[#E11D48]" />
                      <span>Link Google AI Studio Mặc Định (Dự Án / Kho Prompt)</span>
                    </label>
                    <input
                      id="cfg-ai-studio-url"
                      type="url"
                      value={draft.aiStudioUrl || ''}
                      onChange={(e) => setDraft({ ...draft, aiStudioUrl: e.target.value })}
                      placeholder="https://aistudio.google.com/..."
                      className="w-full px-3 py-2 font-tech text-xs bg-white dark:bg-[#080E22] border border-slate-300 dark:border-slate-700"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Dùng làm link dự phòng cho nút LẤY LINK GG AI STUDIO nếu nhân vật chưa gắn link riêng.
                    </p>
                    {linkErrors.aiStudioUrl && (
                      <p className="mt-1 text-xs text-[#E11D48] font-sans">{linkErrors.aiStudioUrl}</p>
                    )}
                  </div>
                </div>

                {/* Site Display Images & Page Background Editor */}
                <div
                  ref={displayEditorSectionRef}
                  className="p-4 border-2 border-[#070B19] dark:border-[#38BDF8] bg-[#F8FAFC] dark:bg-[#050814] space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-pixel text-base font-bold text-[#002BFF] dark:text-[#60A5FA]">
                      <ImageIcon className="w-4 h-4 text-[#E11D48]" />
                      <span>Chỉnh Sửa Ảnh Display &amp; Nền Toàn Trang</span>
                    </div>

                    <div className="inline-flex flex-wrap border border-[#070B19] dark:border-slate-700 bg-white dark:bg-[#080E22]">
                      <button
                        type="button"
                        onClick={() => setActiveDisplayTab('sky')}
                        className={`px-2.5 py-1 font-tech text-[11px] font-bold transition-colors ${
                          activeDisplayTab === 'sky'
                            ? 'bg-[#002BFF] text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:text-[#002BFF]'
                        }`}
                      >
                        Blue Screen Sky
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveDisplayTab('gate')}
                        className={`px-2.5 py-1 font-tech text-[11px] font-bold transition-colors ${
                          activeDisplayTab === 'gate'
                            ? 'bg-[#002BFF] text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:text-[#002BFF]'
                        }`}
                      >
                        Tư Liệu Cổng 00
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveDisplayTab('hero')}
                        className={`px-2.5 py-1 font-tech text-[11px] font-bold transition-colors ${
                          activeDisplayTab === 'hero'
                            ? 'bg-[#002BFF] text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:text-[#002BFF]'
                        }`}
                      >
                        Ảnh Đại Sảnh
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveDisplayTab('bg')}
                        className={`px-2.5 py-1 font-tech text-[11px] font-bold transition-colors ${
                          activeDisplayTab === 'bg'
                            ? 'bg-[#002BFF] text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:text-[#002BFF]'
                        }`}
                      >
                        Nền Toàn Trang
                      </button>
                    </div>
                  </div>

                  {activeDisplayTab === 'sky' ? (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                      <div className="md:col-span-6 space-y-2.5">
                        <div>
                          <label
                            htmlFor="cfg-sky-display-url"
                            className="block font-sans text-xs font-bold mb-1"
                          >
                            Link Ảnh Khung BLUE SCREEN SKY // 04:44:00 (Để trống dùng SVG mặc định)
                          </label>
                          <input
                            id="cfg-sky-display-url"
                            type="text"
                            value={
                              draft.blueScreenSkyImageUrl?.startsWith('data:')
                                ? ''
                                : draft.blueScreenSkyImageUrl || ''
                            }
                            onChange={(e) => {
                              setDraft({ ...draft, blueScreenSkyImageUrl: e.target.value });
                              setUploadSlotInfo((prev) => ({ ...prev, sky: undefined }));
                              setUploadSlotError((prev) => ({ ...prev, sky: undefined }));
                            }}
                            placeholder={
                              draft.blueScreenSkyImageUrl?.startsWith('data:')
                                ? 'Đang dùng ảnh tải từ máy (dán URL để thay thế)'
                                : 'https://... hoặc tải ảnh từ máy bên dưới'
                            }
                            className="w-full px-3 py-2 font-tech text-xs bg-white dark:bg-[#080E22] border border-slate-300 dark:border-slate-700"
                          />
                          {linkErrors.blueScreenSkyImageUrl && (
                            <p className="mt-1 text-xs text-[#E11D48] font-sans">
                              {linkErrors.blueScreenSkyImageUrl}
                            </p>
                          )}
                        </div>

                        <div>
                          <button
                            type="button"
                            disabled={uploadingSlot === 'sky'}
                            onClick={() => skyFileInputRef.current?.click()}
                            className="w-full py-2 px-3 border-2 border-dashed border-[#002BFF] text-[#002BFF] dark:text-[#60A5FA] bg-white dark:bg-[#080E22] font-sans text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#002BFF]/5 disabled:opacity-60 transition-colors"
                          >
                            {uploadingSlot === 'sky' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Đang nén &amp; xử lý ảnh...</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" />
                                <span>Tải Ảnh Blue Screen Sky Từ Máy (JPG / PNG / WebP / GIF)</span>
                              </>
                            )}
                          </button>
                          <input
                            ref={skyFileInputRef}
                            id="cfg-sky-display-file"
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => handleUploadSiteImage('sky', e)}
                            className="hidden"
                          />
                          {uploadSlotError.sky && (
                            <p className="mt-1 text-xs text-[#E11D48] font-sans">
                              {uploadSlotError.sky}
                            </p>
                          )}
                          {draft.blueScreenSkyImageUrl?.startsWith('data:image/') && (
                            <div className="mt-1.5 p-2 bg-blue-50 dark:bg-blue-950/40 border border-[#002BFF]/50 flex items-start gap-1.5 text-[11px] font-sans text-[#002BFF] dark:text-[#93C5FD]">
                              <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>
                                {uploadSlotInfo.sky ||
                                  `Đang dùng ảnh tải từ máy (${estimateDataUrlKb(draft.blueScreenSkyImageUrl)} KB).`}
                              </span>
                            </div>
                          )}
                        </div>

                        <div>
                          <span className="block font-sans text-[11px] font-bold mb-1 text-slate-600 dark:text-slate-300">
                            Chọn Nhanh Từ Kho Tranh Nguyên Bản:
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            {SITE_DISPLAY_PRESETS.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setDraft({ ...draft, blueScreenSkyImageUrl: preset.url });
                                  setUploadSlotInfo((prev) => ({ ...prev, sky: undefined }));
                                  setUploadSlotError((prev) => ({ ...prev, sky: undefined }));
                                }}
                                className="px-2 py-1.5 text-left font-sans text-[11px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080E22] hover:border-[#002BFF] truncate"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setDraft({
                              ...draft,
                              blueScreenSkyImageUrl: '',
                              blueScreenSkyPosX: DEFAULT_DISPLAY_SETTINGS.posX,
                              blueScreenSkyPosY: DEFAULT_DISPLAY_SETTINGS.posY,
                              blueScreenSkyScale: DEFAULT_DISPLAY_SETTINGS.scale,
                            });
                            setUploadSlotInfo((prev) => ({ ...prev, sky: undefined }));
                            setUploadSlotError((prev) => ({ ...prev, sky: undefined }));
                          }}
                          className="px-2.5 py-1.5 border border-[#E11D48]/60 text-[#E11D48] font-tech text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#E11D48] hover:text-white transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Dùng Đồ Họa Biển Báo SVG Mặc Định</span>
                        </button>
                      </div>

                      <div className="md:col-span-6">
                        <DisplayImageEditor
                          imageUrl={draft.blueScreenSkyImageUrl?.trim() || undefined}
                          name="Blue Screen Sky // 04:44"
                          entityId="SKY-00"
                          posX={draft.blueScreenSkyPosX}
                          posY={draft.blueScreenSkyPosY}
                          scale={draft.blueScreenSkyScale}
                          showFitToggle={false}
                          aspectClass="aspect-[320/220]"
                          idPrefix="sky-display"
                          emptyFallback={
                            <div className="w-full h-full bg-gradient-to-br from-[#002BFF] via-[#1D4ED8] to-[#070B19] flex flex-col items-center justify-center p-4 text-center text-white">
                              <span className="font-pixel text-sm font-bold text-sky-200">
                                ĐANG DÙNG BIỂN BÁO SVG MẶC ĐỊNH
                              </span>
                              <span className="font-tech text-[10px] text-white/75 mt-1">
                                Tải ảnh từ máy, dán link https:// hoặc chọn tranh mẫu bên trái để đổi ảnh khung BLUE SCREEN SKY.
                              </span>
                            </div>
                          }
                          onChange={(next) =>
                            setDraft({
                              ...draft,
                              blueScreenSkyPosX: next.posX,
                              blueScreenSkyPosY: next.posY,
                              blueScreenSkyScale: next.scale,
                            })
                          }
                        />
                      </div>
                    </div>
                  ) : activeDisplayTab === 'gate' ? (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                      <div className="md:col-span-6 space-y-2.5">
                        <div>
                          <label
                            htmlFor="cfg-gate-display-url"
                            className="block font-sans text-xs font-bold mb-1"
                          >
                            Link Ảnh Display Màn Hình Cổng Vào (URL https:// hoặc tải từ máy)
                          </label>
                          <input
                            id="cfg-gate-display-url"
                            type="text"
                            value={
                              draft.gateDisplayImageUrl?.startsWith('data:')
                                ? ''
                                : draft.gateDisplayImageUrl || ''
                            }
                            onChange={(e) => {
                              setDraft({ ...draft, gateDisplayImageUrl: e.target.value });
                              setUploadSlotInfo((prev) => ({ ...prev, gate: undefined }));
                              setUploadSlotError((prev) => ({ ...prev, gate: undefined }));
                            }}
                            placeholder={
                              draft.gateDisplayImageUrl?.startsWith('data:')
                                ? 'Đang dùng ảnh tải từ máy (dán URL để thay thế)'
                                : DEFAULT_GATE_ARTWORK_URL
                            }
                            className="w-full px-3 py-2 font-tech text-xs bg-white dark:bg-[#080E22] border border-slate-300 dark:border-slate-700"
                          />
                          {linkErrors.gateDisplayImageUrl && (
                            <p className="mt-1 text-xs text-[#E11D48] font-sans">
                              {linkErrors.gateDisplayImageUrl}
                            </p>
                          )}
                        </div>

                        <div>
                          <button
                            type="button"
                            disabled={uploadingSlot === 'gate'}
                            onClick={() => gateFileInputRef.current?.click()}
                            className="w-full py-2 px-3 border-2 border-dashed border-[#002BFF] text-[#002BFF] dark:text-[#60A5FA] bg-white dark:bg-[#080E22] font-sans text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#002BFF]/5 disabled:opacity-60 transition-colors"
                          >
                            {uploadingSlot === 'gate' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Đang nén &amp; xử lý ảnh...</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" />
                                <span>Tải Ảnh Cổng Vào Từ Máy (JPG / PNG / WebP / GIF)</span>
                              </>
                            )}
                          </button>
                          <input
                            ref={gateFileInputRef}
                            id="cfg-gate-display-file"
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => handleUploadSiteImage('gate', e)}
                            className="hidden"
                          />
                          {uploadSlotError.gate && (
                            <p className="mt-1 text-xs text-[#E11D48] font-sans">
                              {uploadSlotError.gate}
                            </p>
                          )}
                          {draft.gateDisplayImageUrl?.startsWith('data:image/') && (
                            <div className="mt-1.5 p-2 bg-blue-50 dark:bg-blue-950/40 border border-[#002BFF]/50 flex items-start gap-1.5 text-[11px] font-sans text-[#002BFF] dark:text-[#93C5FD]">
                              <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>
                                {uploadSlotInfo.gate ||
                                  `Đang dùng ảnh tải từ máy (${estimateDataUrlKb(draft.gateDisplayImageUrl)} KB).`}
                              </span>
                            </div>
                          )}
                        </div>

                        <div>
                          <span className="block font-sans text-[11px] font-bold mb-1 text-slate-600 dark:text-slate-300">
                            Chọn Nhanh Từ Kho Tranh Nguyên Bản:
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            {SITE_DISPLAY_PRESETS.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setDraft({ ...draft, gateDisplayImageUrl: preset.url });
                                  setUploadSlotInfo((prev) => ({ ...prev, gate: undefined }));
                                  setUploadSlotError((prev) => ({ ...prev, gate: undefined }));
                                }}
                                className="px-2 py-1.5 text-left font-sans text-[11px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080E22] hover:border-[#002BFF] truncate"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setDraft({
                              ...draft,
                              gateDisplayImageUrl: '',
                              gateDisplayPosX: DEFAULT_DISPLAY_SETTINGS.posX,
                              gateDisplayPosY: DEFAULT_DISPLAY_SETTINGS.posY,
                              gateDisplayScale: DEFAULT_DISPLAY_SETTINGS.scale,
                            });
                            setUploadSlotInfo((prev) => ({ ...prev, gate: undefined }));
                            setUploadSlotError((prev) => ({ ...prev, gate: undefined }));
                          }}
                          className="px-2.5 py-1.5 border border-[#E11D48]/60 text-[#E11D48] font-tech text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#E11D48] hover:text-white transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Khôi Phục Ảnh Cổng Mặc Định</span>
                        </button>
                      </div>

                      <div className="md:col-span-6">
                        <DisplayImageEditor
                          imageUrl={draft.gateDisplayImageUrl?.trim() || DEFAULT_GATE_ARTWORK_URL}
                          name="Ảnh Cổng Vào 04:44"
                          entityId="GATE-00"
                          posX={draft.gateDisplayPosX}
                          posY={draft.gateDisplayPosY}
                          scale={draft.gateDisplayScale}
                          showFitToggle={false}
                          aspectClass="aspect-[16/9]"
                          idPrefix="gate-display"
                          onChange={(next) =>
                            setDraft({
                              ...draft,
                              gateDisplayPosX: next.posX,
                              gateDisplayPosY: next.posY,
                              gateDisplayScale: next.scale,
                            })
                          }
                        />
                      </div>
                    </div>
                  ) : activeDisplayTab === 'hero' ? (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                      <div className="md:col-span-6 space-y-2.5">
                        <div>
                          <label
                            htmlFor="cfg-hero-display-url"
                            className="block font-sans text-xs font-bold mb-1"
                          >
                            Link Ảnh Display Đại Sảnh (Để trống sẽ dùng Đồ Họa Biển Báo SVG)
                          </label>
                          <input
                            id="cfg-hero-display-url"
                            type="text"
                            value={
                              draft.heroDisplayImageUrl?.startsWith('data:')
                                ? ''
                                : draft.heroDisplayImageUrl || ''
                            }
                            onChange={(e) => {
                              setDraft({ ...draft, heroDisplayImageUrl: e.target.value });
                              setUploadSlotInfo((prev) => ({ ...prev, hero: undefined }));
                              setUploadSlotError((prev) => ({ ...prev, hero: undefined }));
                            }}
                            placeholder={
                              draft.heroDisplayImageUrl?.startsWith('data:')
                                ? 'Đang dùng ảnh tải từ máy (dán URL để thay thế)'
                                : 'https://... hoặc tải ảnh từ máy bên dưới'
                            }
                            className="w-full px-3 py-2 font-tech text-xs bg-white dark:bg-[#080E22] border border-slate-300 dark:border-slate-700"
                          />
                          {linkErrors.heroDisplayImageUrl && (
                            <p className="mt-1 text-xs text-[#E11D48] font-sans">
                              {linkErrors.heroDisplayImageUrl}
                            </p>
                          )}
                        </div>

                        <div>
                          <button
                            type="button"
                            disabled={uploadingSlot === 'hero'}
                            onClick={() => heroFileInputRef.current?.click()}
                            className="w-full py-2 px-3 border-2 border-dashed border-[#002BFF] text-[#002BFF] dark:text-[#60A5FA] bg-white dark:bg-[#080E22] font-sans text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#002BFF]/5 disabled:opacity-60 transition-colors"
                          >
                            {uploadingSlot === 'hero' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Đang nén &amp; xử lý ảnh...</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" />
                                <span>Tải Ảnh Đại Sảnh Từ Máy (JPG / PNG / WebP / GIF)</span>
                              </>
                            )}
                          </button>
                          <input
                            ref={heroFileInputRef}
                            id="cfg-hero-display-file"
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => handleUploadSiteImage('hero', e)}
                            className="hidden"
                          />
                          {uploadSlotError.hero && (
                            <p className="mt-1 text-xs text-[#E11D48] font-sans">
                              {uploadSlotError.hero}
                            </p>
                          )}
                          {draft.heroDisplayImageUrl?.startsWith('data:image/') && (
                            <div className="mt-1.5 p-2 bg-blue-50 dark:bg-blue-950/40 border border-[#002BFF]/50 flex items-start gap-1.5 text-[11px] font-sans text-[#002BFF] dark:text-[#93C5FD]">
                              <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>
                                {uploadSlotInfo.hero ||
                                  `Đang dùng ảnh tải từ máy (${estimateDataUrlKb(draft.heroDisplayImageUrl)} KB).`}
                              </span>
                            </div>
                          )}
                        </div>

                        <div>
                          <span className="block font-sans text-[11px] font-bold mb-1 text-slate-600 dark:text-slate-300">
                            Chọn Nhanh Từ Kho Tranh Nguyên Bản:
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            {SITE_DISPLAY_PRESETS.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setDraft({ ...draft, heroDisplayImageUrl: preset.url });
                                  setUploadSlotInfo((prev) => ({ ...prev, hero: undefined }));
                                  setUploadSlotError((prev) => ({ ...prev, hero: undefined }));
                                }}
                                className="px-2 py-1.5 text-left font-sans text-[11px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080E22] hover:border-[#002BFF] truncate"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setDraft({
                              ...draft,
                              heroDisplayImageUrl: '',
                              heroDisplayPosX: DEFAULT_DISPLAY_SETTINGS.posX,
                              heroDisplayPosY: DEFAULT_DISPLAY_SETTINGS.posY,
                              heroDisplayScale: DEFAULT_DISPLAY_SETTINGS.scale,
                            });
                            setUploadSlotInfo((prev) => ({ ...prev, hero: undefined }));
                            setUploadSlotError((prev) => ({ ...prev, hero: undefined }));
                          }}
                          className="px-2.5 py-1.5 border border-[#E11D48]/60 text-[#E11D48] font-tech text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#E11D48] hover:text-white transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Dùng Đồ Họa Biển Báo SVG Mặc Định</span>
                        </button>
                      </div>

                      <div className="md:col-span-6">
                        <DisplayImageEditor
                          imageUrl={draft.heroDisplayImageUrl?.trim() || undefined}
                          name="Ảnh Đại Sảnh Lưu Trữ"
                          entityId="HERO-00"
                          posX={draft.heroDisplayPosX}
                          posY={draft.heroDisplayPosY}
                          scale={draft.heroDisplayScale}
                          showFitToggle={false}
                          aspectClass="aspect-[16/10]"
                          idPrefix="hero-display"
                          emptyFallback={
                            <div className="w-full h-full bg-gradient-to-br from-[#002BFF] via-[#1D4ED8] to-[#070B19] flex flex-col items-center justify-center p-4 text-center text-white">
                              <span className="font-pixel text-sm font-bold text-sky-200">
                                ĐANG DÙNG BIỂN BÁO SVG MẶC ĐỊNH
                              </span>
                              <span className="font-tech text-[10px] text-white/75 mt-1">
                                Dán link ảnh https:// hoặc chọn tranh mẫu bên trái để thay thế ảnh hiển thị Đại Sảnh.
                              </span>
                            </div>
                          }
                          onChange={(next) =>
                            setDraft({
                              ...draft,
                              heroDisplayPosX: next.posX,
                              heroDisplayPosY: next.posY,
                              heroDisplayScale: next.scale,
                            })
                          }
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                      <div className="md:col-span-6 space-y-2.5">
                        <div>
                          <label
                            htmlFor="cfg-bg-display-url"
                            className="block font-sans text-xs font-bold mb-1"
                          >
                            Link Ảnh Nền Toàn Trang (Hiển thị phía sau Cổng Vào &amp; Đại Sảnh)
                          </label>
                          <input
                            id="cfg-bg-display-url"
                            type="text"
                            value={
                              draft.pageBgImageUrl?.startsWith('data:')
                                ? ''
                                : draft.pageBgImageUrl || ''
                            }
                            onChange={(e) => {
                              setDraft({ ...draft, pageBgImageUrl: e.target.value });
                              setUploadSlotInfo((prev) => ({ ...prev, bg: undefined }));
                              setUploadSlotError((prev) => ({ ...prev, bg: undefined }));
                            }}
                            placeholder={
                              draft.pageBgImageUrl?.startsWith('data:')
                                ? 'Đang dùng ảnh nền tải từ máy (dán URL để thay thế)'
                                : 'https://... hoặc tải ảnh nền từ máy bên dưới'
                            }
                            className="w-full px-3 py-2 font-tech text-xs bg-white dark:bg-[#080E22] border border-slate-300 dark:border-slate-700"
                          />
                          {linkErrors.pageBgImageUrl && (
                            <p className="mt-1 text-xs text-[#E11D48] font-sans">
                              {linkErrors.pageBgImageUrl}
                            </p>
                          )}
                        </div>

                        <div>
                          <button
                            type="button"
                            disabled={uploadingSlot === 'bg'}
                            onClick={() => bgFileInputRef.current?.click()}
                            className="w-full py-2 px-3 border-2 border-dashed border-[#002BFF] text-[#002BFF] dark:text-[#60A5FA] bg-white dark:bg-[#080E22] font-sans text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#002BFF]/5 disabled:opacity-60 transition-colors"
                          >
                            {uploadingSlot === 'bg' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Đang nén &amp; xử lý ảnh nền...</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" />
                                <span>Tải Ảnh Nền Từ Máy (JPG / PNG / WebP / GIF)</span>
                              </>
                            )}
                          </button>
                          <input
                            ref={bgFileInputRef}
                            id="cfg-bg-display-file"
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => handleUploadSiteImage('bg', e)}
                            className="hidden"
                          />
                          {uploadSlotError.bg && (
                            <p className="mt-1 text-xs text-[#E11D48] font-sans">
                              {uploadSlotError.bg}
                            </p>
                          )}
                          {draft.pageBgImageUrl?.startsWith('data:image/') && (
                            <div className="mt-1.5 p-2 bg-blue-50 dark:bg-blue-950/40 border border-[#002BFF]/50 flex items-start gap-1.5 text-[11px] font-sans text-[#002BFF] dark:text-[#93C5FD]">
                              <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>
                                {uploadSlotInfo.bg ||
                                  `Đang dùng ảnh nền tải từ máy (${estimateDataUrlKb(draft.pageBgImageUrl)} KB).`}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Opacity & Blur Sliders */}
                        {(() => {
                          const bgNorm = normalizePageBgSettings({
                            posX: draft.pageBgPosX,
                            posY: draft.pageBgPosY,
                            scale: draft.pageBgScale,
                            opacity: draft.pageBgOpacity,
                            blur: draft.pageBgBlur,
                          });
                          return (
                            <div className="p-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080E22] space-y-2.5">
                              <div>
                                <div className="flex items-center justify-between font-tech text-[11px] mb-1">
                                  <label
                                    htmlFor="cfg-bg-opacity"
                                    className="font-bold text-slate-700 dark:text-slate-200"
                                  >
                                    Độ Rõ Ảnh Nền (Opacity)
                                  </label>
                                  <span className="text-[#002BFF] dark:text-[#60A5FA] font-bold">
                                    {bgNorm.opacity}%
                                  </span>
                                </div>
                                <input
                                  id="cfg-bg-opacity"
                                  type="range"
                                  min={10}
                                  max={100}
                                  step={1}
                                  value={bgNorm.opacity}
                                  onChange={(e) =>
                                    setDraft({
                                      ...draft,
                                      pageBgOpacity: Number(e.target.value),
                                    })
                                  }
                                  className="w-full accent-[#002BFF]"
                                />
                              </div>

                              <div>
                                <div className="flex items-center justify-between font-tech text-[11px] mb-1">
                                  <label
                                    htmlFor="cfg-bg-blur"
                                    className="font-bold text-slate-700 dark:text-slate-200"
                                  >
                                    Độ Mờ Nền (Blur)
                                  </label>
                                  <span className="text-[#002BFF] dark:text-[#60A5FA] font-bold">
                                    {bgNorm.blur}px
                                  </span>
                                </div>
                                <input
                                  id="cfg-bg-blur"
                                  type="range"
                                  min={0}
                                  max={16}
                                  step={1}
                                  value={bgNorm.blur}
                                  onChange={(e) =>
                                    setDraft({
                                      ...draft,
                                      pageBgBlur: Number(e.target.value),
                                    })
                                  }
                                  className="w-full accent-[#002BFF]"
                                />
                              </div>
                            </div>
                          );
                        })()}

                        <div>
                          <span className="block font-sans text-[11px] font-bold mb-1 text-slate-600 dark:text-slate-300">
                            Chọn Nhanh Từ Kho Tranh Nguyên Bản:
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            {SITE_DISPLAY_PRESETS.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setDraft({ ...draft, pageBgImageUrl: preset.url });
                                  setUploadSlotInfo((prev) => ({ ...prev, bg: undefined }));
                                  setUploadSlotError((prev) => ({ ...prev, bg: undefined }));
                                }}
                                className="px-2 py-1.5 text-left font-sans text-[11px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080E22] hover:border-[#002BFF] truncate"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setDraft({
                              ...draft,
                              pageBgImageUrl: '',
                              pageBgPosX: DEFAULT_PAGE_BG_SETTINGS.posX,
                              pageBgPosY: DEFAULT_PAGE_BG_SETTINGS.posY,
                              pageBgScale: DEFAULT_PAGE_BG_SETTINGS.scale,
                              pageBgOpacity: DEFAULT_PAGE_BG_SETTINGS.opacity,
                              pageBgBlur: DEFAULT_PAGE_BG_SETTINGS.blur,
                            });
                            setUploadSlotInfo((prev) => ({ ...prev, bg: undefined }));
                            setUploadSlotError((prev) => ({ ...prev, bg: undefined }));
                          }}
                          className="px-2.5 py-1.5 border border-[#E11D48]/60 text-[#E11D48] font-tech text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#E11D48] hover:text-white transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Dùng Nền Lưới Mặc Định</span>
                        </button>
                      </div>

                      <div className="md:col-span-6 space-y-2">
                        <DisplayImageEditor
                          imageUrl={draft.pageBgImageUrl?.trim() || undefined}
                          name="Ảnh Nền Toàn Trang"
                          entityId="PAGE-BG"
                          posX={draft.pageBgPosX}
                          posY={draft.pageBgPosY}
                          scale={draft.pageBgScale}
                          showFitToggle={false}
                          aspectClass="aspect-[16/9]"
                          idPrefix="page-bg"
                          emptyFallback={
                            <div className="w-full h-full denchuu-grid-bg flex flex-col items-center justify-center p-4 text-center">
                              <span className="font-pixel text-sm font-bold text-[#002BFF] dark:text-[#60A5FA]">
                                ĐANG DÙNG NỀN LƯỚI MẶC ĐỊNH
                              </span>
                              <span className="font-tech text-[10px] text-slate-600 dark:text-slate-300 mt-1">
                                Tải ảnh từ máy, dán link https:// hoặc chọn tranh mẫu bên trái để đặt làm nền tổng phía sau web.
                              </span>
                            </div>
                          }
                          onChange={(next) =>
                            setDraft({
                              ...draft,
                              pageBgPosX: next.posX,
                              pageBgPosY: next.posY,
                              pageBgScale: next.scale,
                            })
                          }
                        />
                        <p className="font-tech text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          Ảnh nền cố định phía sau Cổng Vào &amp; Đại Sảnh · Kéo khung ảnh trên để căn vị trí, điều chỉnh Độ Rõ &amp; Độ Mờ rồi bấm Lưu Cấu Hình Công Khai.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Owner Tag Management (Add / Rename / Delete Existing Tags) */}
                <TagManagerPanel
                  tags={availableTags}
                  entities={entities}
                  onAddTag={onAddTag}
                  onRenameTag={onRenameTag}
                  onDeleteTag={onDeleteTag}
                />

                <div className="flex items-center gap-2 font-pixel text-lg font-bold text-[#070B19] dark:text-white pt-1">
                  <Sparkles className="w-4 h-4 text-[#E11D48]" />
                  <span>Tùy Chỉnh Văn Bản, Giao Diện &amp; Nhạc Nền Toàn Trang</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="cfg-brand-title" className="block font-sans text-xs font-bold mb-1">
                      Tên Thương Hiệu Nền Tảng
                    </label>
                    <input
                      id="cfg-brand-title"
                      type="text"
                      value={draft.brandTitle}
                      onChange={(e) => setDraft({ ...draft, brandTitle: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                    />
                  </div>

                  <div>
                    <label htmlFor="cfg-brand-sub" className="block font-sans text-xs font-bold mb-1">
                      Dòng Yết Thị Phụ Đề
                    </label>
                    <input
                      id="cfg-brand-sub"
                      type="text"
                      value={draft.brandSubtitle}
                      onChange={(e) => setDraft({ ...draft, brandSubtitle: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="cfg-gate-head" className="block font-sans text-xs font-bold mb-1">
                      Tiêu Đề Màn Hình Mở Đầu
                    </label>
                    <input
                      id="cfg-gate-head"
                      type="text"
                      value={draft.gateHeadline}
                      onChange={(e) => setDraft({ ...draft, gateHeadline: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                    />
                  </div>

                  <div>
                    <label htmlFor="cfg-gate-btn" className="block font-sans text-xs font-bold mb-1">
                      Nhãn Nút Bước Vào
                    </label>
                    <input
                      id="cfg-gate-btn"
                      type="text"
                      value={draft.gateButtonLabel}
                      onChange={(e) => setDraft({ ...draft, gateButtonLabel: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="cfg-gate-sub" className="block font-sans text-xs font-bold mb-1">
                    Lời Tựa Màn Hình Mở Đầu
                  </label>
                  <textarea
                    id="cfg-gate-sub"
                    rows={2}
                    value={draft.gateSubtext}
                    onChange={(e) => setDraft({ ...draft, gateSubtext: e.target.value })}
                    className="w-full p-2.5 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                  />
                </div>

                <div>
                  <label htmlFor="cfg-hero-head" className="block font-sans text-xs font-bold mb-1">
                    Tiêu Đề Đại Sảnh Lưu Trữ
                  </label>
                  <input
                    id="cfg-hero-head"
                    type="text"
                    value={draft.heroHeadline}
                    onChange={(e) => setDraft({ ...draft, heroHeadline: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                  />
                </div>

                <div>
                  <label htmlFor="cfg-hero-desc" className="block font-sans text-xs font-bold mb-1">
                    Lời Dẫn Đại Sảnh Lưu Trữ
                  </label>
                  <textarea
                    id="cfg-hero-desc"
                    rows={2}
                    value={draft.heroDescription}
                    onChange={(e) => setDraft({ ...draft, heroDescription: e.target.value })}
                    className="w-full p-2.5 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="cfg-default-theme" className="block font-sans text-xs font-bold mb-1">
                      Giao Diện Mặc Định
                    </label>
                    <select
                      id="cfg-default-theme"
                      value={draft.defaultTheme}
                      onChange={(e) =>
                        setDraft({ ...draft, defaultTheme: e.target.value as RealityTheme })
                      }
                      className="w-full px-3 py-2 text-xs bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                    >
                      <option value="daylight">Bạch Nhật Biển Báo</option>
                      <option value="risograph">Bản Khắc Mực Lam</option>
                      <option value="midnight">Tĩnh Điện Đêm Thâu</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cfg-bgm-preset" className="block font-sans text-xs font-bold mb-1">
                      Nhạc Nền Mặc Định
                    </label>
                    <select
                      id="cfg-bgm-preset"
                      value={draft.bgmPreset}
                      onChange={(e) =>
                        setDraft({ ...draft, bgmPreset: e.target.value as BgmPreset })
                      }
                      className="w-full px-3 py-2 text-xs bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                    >
                      {BGM_TRACKS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cfg-bgm-vol" className="block font-sans text-xs font-bold mb-1">
                      Âm Lượng Mặc Định: {draft.bgmVolume}%
                    </label>
                    <input
                      id="cfg-bgm-vol"
                      type="range"
                      min={10}
                      max={95}
                      value={draft.bgmVolume}
                      onChange={(e) =>
                        setDraft({ ...draft, bgmVolume: parseInt(e.target.value, 10) })
                      }
                      className="w-full mt-2 accent-[#002BFF]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="cfg-footer-note" className="block font-sans text-xs font-bold mb-1">
                    Dòng Chữ Bản Quyền Chân Trang
                  </label>
                  <input
                    id="cfg-footer-note"
                    type="text"
                    value={draft.footerNote}
                    onChange={(e) => setDraft({ ...draft, footerNote: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#F8FAFC] dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
                  />
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 border border-slate-300 dark:border-slate-700 font-sans text-xs font-semibold"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="px-5 py-2.5 bg-[#002BFF] text-white font-sans text-xs font-bold hover:bg-[#1D4ED8] disabled:opacity-50 inline-flex items-center gap-1.5 shadow-[4px_4px_0px_#070B19]"
                  >
                    {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>Lưu Cấu Hình Công Khai</span>
                  </button>
                </div>
                </form>
              )}
            </>
          )}

          {statusMsg && (
            <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-[#002BFF] font-sans text-xs text-[#002BFF] dark:text-[#93C5FD]">
              {statusMsg}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-[#E11D48] font-sans text-xs text-[#E11D48]">
              {errorMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
