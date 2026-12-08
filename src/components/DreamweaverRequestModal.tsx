import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Inbox,
  Loader2,
  LogIn,
  Moon,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  DreamweaverAccessRequest,
  DreamweaverRequestStatus,
  DreamweaverRequestSubmissionDraft,
  PasserbyProfile,
} from '../types';
import {
  formatDreamweaverRequestStatusLabel,
  normalizeCallsign,
  normalizeDreamweaverEmail,
  validateDreamweaverRequestDraft,
} from '../utils/archiveLogic';

interface DreamweaverRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  isOwner: boolean;
  isDreamweaver: boolean;
  profile: PasserbyProfile | null;
  requestRecord: DreamweaverAccessRequest | null;
  pendingOwnerRequestCount: number;
  onSignIn: () => Promise<void>;
  onSubmitRequest: (
    draft: Omit<DreamweaverRequestSubmissionDraft, 'requesterEmail'>
  ) => Promise<void>;
  onWithdrawRequest: () => Promise<void>;
  onEnterDreamweaverTab: () => void;
  onOpenOwnerDreamweaverManager: () => void;
}

export const DreamweaverRequestModal: React.FC<DreamweaverRequestModalProps> = ({
  isOpen,
  onClose,
  user,
  isOwner,
  isDreamweaver,
  profile,
  requestRecord,
  pendingOwnerRequestCount,
  onSignIn,
  onSubmitRequest,
  onWithdrawRequest,
  onEnterDreamweaverTab,
  onOpenOwnerDreamweaverManager,
}) => {
  const [requesterName, setRequesterName] = useState('');
  const [requesterCallsign, setRequesterCallsign] = useState('@passerby');
  const [reason, setReason] = useState('');
  const [isEditingPending, setIsEditingPending] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isBusy, setIsBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormErrors({});
    setStatusMsg(null);
    setErrorMsg(null);
    setIsEditingPending(false);

    const fallbackName =
      requestRecord?.requesterName ||
      profile?.displayName ||
      user?.displayName ||
      'Người Sang Đường';
    const fallbackCallsign =
      requestRecord?.requesterCallsign ||
      profile?.callsign ||
      (user ? `@passerby_${user.uid.slice(0, 4)}` : '@passerby');

    setRequesterName(fallbackName);
    setRequesterCallsign(fallbackCallsign);
    setReason(requestRecord?.reason || '');
  }, [isOpen, requestRecord, profile, user]);

  if (!isOpen) return null;

  const isSignedInVerified = Boolean(user && user.emailVerified && user.email);
  const verifiedEmail = user?.email ? normalizeDreamweaverEmail(user.email) : '';
  const requestStatus: DreamweaverRequestStatus = requestRecord?.status ?? 'none';

  const handleSignInClick = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    try {
      await onSignIn();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể đăng nhập tài khoản Google lúc này.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedInVerified) return;

    const normalizedCallsign = normalizeCallsign(
      requesterCallsign,
      `passerby_${user!.uid.slice(0, 4)}`
    );
    const trimmedName = requesterName.trim();
    const trimmedReason = reason.trim();

    const check = validateDreamweaverRequestDraft({
      requesterEmail: verifiedEmail,
      requesterName: trimmedName,
      requesterCallsign: normalizedCallsign,
      reason: trimmedReason,
    });

    if (!check.valid) {
      setFormErrors(check.errors);
      setErrorMsg('Vui lòng kiểm tra lại các trường còn thiếu bên dưới.');
      return;
    }

    setFormErrors({});
    setIsBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onSubmitRequest({
        requesterName: trimmedName,
        requesterCallsign: normalizedCallsign,
        reason: trimmedReason,
      });
      setRequesterCallsign(normalizedCallsign);
      setIsEditingPending(false);
      setStatusMsg(
        'Đã gửi yêu cầu cấp quyền Kẻ Dệt Mộng tới Hòm Thư Chủ Quán. Hệ thống sẽ mở khóa ngay khi Chủ Quán duyệt.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể gửi yêu cầu cấp quyền lúc này.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleWithdraw = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onWithdrawRequest();
      setReason('');
      setIsEditingPending(false);
      setStatusMsg('Đã thu hồi yêu cầu cấp quyền Kẻ Dệt Mộng.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể thu hồi yêu cầu lúc này.');
    } finally {
      setIsBusy(false);
    }
  };

  const showSubmissionForm =
    isSignedInVerified &&
    !isOwner &&
    !isDreamweaver &&
    (requestStatus !== 'pending' || isEditingPending);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-[#040712]/84 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dreamweaver-request-modal-title"
      data-testid="dreamweaver-request-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="retro-box w-full max-w-[660px] max-h-[92vh] flex flex-col overflow-hidden">
        {/* Titlebar */}
        <div className="retro-titlebar shrink-0 !bg-[#4C1D95]">
          <div className="flex items-center gap-2 min-w-0">
            <Moon className="w-4 h-4 shrink-0 text-[#DDD6FE]" />
            <h2
              id="dreamweaver-request-modal-title"
              className="font-pixel text-sm sm:text-base font-bold truncate"
            >
              YÊU_CẦU_QUYỀN_KẺ_DỆT_MỘNG.REQ
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ yêu cầu quyền Kẻ Dệt Mộng"
            className="w-6 h-6 bg-white text-[#4C1D95] border border-[#070B19] font-black text-base leading-none flex items-center justify-center hover:bg-[#E11D48] hover:text-white transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 bg-[var(--bg-surface)] text-[var(--text-main)] space-y-4">
          {/* Status Banner */}
          <div className="p-3.5 border-2 border-[#6D28D9] bg-[#F5F3FF] dark:bg-[#140B2E] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-tech text-[11px] font-bold text-[#5B21B6] dark:text-[#DDD6FE]">
                ☾ PHÂN TẦNG ĐẶC QUYỀN · KẺ DỆT MỘNG (DREAMWEAVER // 夢織)
              </div>
              <span className="px-2 py-0.5 bg-[#5B21B6] text-white font-tech text-[10px] font-bold">
                {isOwner
                  ? 'CHỦ QUÁN · TOÀN QUYỀN'
                  : formatDreamweaverRequestStatusLabel(requestStatus, isDreamweaver)}
              </span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              Các hồ sơ nhân vật ở chế độ <strong>Kẻ Dệt Mộng</strong> được tách biệt khỏi danh mục công khai. Sau khi gửi yêu cầu và được <strong>Chủ Quán</strong> duyệt, tài khoản Google của bạn sẽ tự động mở khóa toàn bộ phân khu <strong>Kẻ Dệt Mộng</strong>.
            </p>
          </div>

          {statusMsg && (
            <div className="p-3 border-2 border-[#5B21B6] bg-[#F5F3FF] dark:bg-[#1E103C] text-xs text-[#5B21B6] dark:text-[#DDD6FE] flex items-center gap-2 font-sans font-semibold">
              <Check className="w-4 h-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 border-2 border-[#E11D48] bg-rose-50 dark:bg-rose-950/40 text-xs text-[#E11D48] font-sans">
              {errorMsg}
            </div>
          )}

          {/* State 1: Verified Owner */}
          {isOwner ? (
            <div className="p-4 border-2 border-[#070B19] dark:border-[#7C3AED] bg-[var(--bg-sub)] space-y-3">
              <div className="flex items-center gap-2 font-pixel text-base font-bold text-[#5B21B6] dark:text-[#DDD6FE]">
                <ShieldCheck className="w-5 h-5" />
                <span>Bạn đang là Chủ Quán (Toàn quyền Kẻ Dệt Mộng)</span>
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Bạn có thể xem hòm thư yêu cầu xin cấp quyền từ Người Sang Đường và duyệt cấp quyền 1-chạm trong Bảng Quản Trị Chủ Quán.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOwnerDreamweaverManager();
                  }}
                  className="px-4 py-2 bg-[#5B21B6] hover:bg-[#4C1D95] text-white border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] font-pixel text-xs font-bold inline-flex items-center gap-2"
                >
                  <Inbox className="w-4 h-4" />
                  <span>
                    MỞ HÒM THƯ YÊU CẦU DỆT MỘNG
                    {pendingOwnerRequestCount > 0 ? ` (${pendingOwnerRequestCount} CHỜ)` : ''}
                  </span>
                </button>
              </div>
            </div>
          ) : isDreamweaver ? (
            /* State 2: Already Active Dreamweaver */
            <div className="p-4 border-2 border-[#5B21B6] bg-[#F5F3FF] dark:bg-[#160D33] space-y-3">
              <div className="flex items-center gap-2 font-pixel text-base font-bold text-[#5B21B6] dark:text-[#DDD6FE]">
                <Sparkles className="w-5 h-5" />
                <span>Tài khoản của bạn đã có quyền Kẻ Dệt Mộng!</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                Email <strong>{verifiedEmail}</strong> đã được Chủ Quán kích hoạt quyền <strong>Kẻ Dệt Mộng</strong>. Toàn bộ hồ sơ giới hạn hiện đã hiển thị trong lưu trữ và tab riêng.
              </p>
              {requestRecord?.ownerReply && (
                <div className="p-2.5 border border-[#7C3AED] bg-white/80 dark:bg-[#0B1028] text-xs">
                  <span className="font-tech text-[10px] font-bold text-[#6D28D9] dark:text-[#C4B5FD] block mb-0.5">
                    LỜI NHẮN TỪ CHỦ QUÁN:
                  </span>
                  <span>{requestRecord.ownerReply}</span>
                </div>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onEnterDreamweaverTab();
                    onClose();
                  }}
                  className="px-4 py-2 bg-[#5B21B6] hover:bg-[#4C1D95] text-white border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] font-pixel text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Moon className="w-4 h-4" />
                  <span>VÀO PHÂN KHU KẺ DỆT MỘNG</span>
                </button>
              </div>
            </div>
          ) : !isSignedInVerified ? (
            /* State 3: Not Signed In */
            <div className="p-5 border-2 border-[var(--border)] bg-[var(--bg-sub)] space-y-4">
              <div className="space-y-1.5">
                <div className="font-pixel text-base font-bold text-[var(--text-main)]">
                  Đăng nhập Google để gửi yêu cầu cấp quyền Kẻ Dệt Mộng
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Hệ thống gắn quyền Kẻ Dệt Mộng trực tiếp vào địa chỉ <strong>Email Google đã xác thực</strong> của bạn. Hãy đăng nhập trước để gửi lời nhắn xin gia nhập tới Chủ Quán.
                </p>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleSignInClick}
                className="px-4 py-2.5 bg-[#5B21B6] hover:bg-[#4C1D95] text-white border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] disabled:opacity-60 font-pixel text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors"
              >
                {isBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>ĐĂNG NHẬP GOOGLE ĐỂ GỬI YÊU CẦU</span>
              </button>
            </div>
          ) : (
            <>
              {/* State 4: Pending Request Summary */}
              {requestStatus === 'pending' && requestRecord && !isEditingPending && (
                <div className="p-4 border-2 border-amber-500 bg-amber-50/70 dark:bg-amber-950/25 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-pixel text-sm sm:text-base font-bold text-amber-800 dark:text-amber-300">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>Yêu cầu của bạn đang chờ Chủ Quán xét duyệt</span>
                    </div>
                    <span className="font-tech text-[10px] text-amber-700 dark:text-amber-300">
                      Gửi lúc {new Date(requestRecord.submittedAt).toLocaleString('vi-VN')}
                    </span>
                  </div>

                  <div className="p-3 border border-amber-400/70 bg-white/85 dark:bg-[#080E22] space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2 font-tech text-[11px]">
                      <strong className="text-[var(--text-main)]">
                        {requestRecord.requesterName}
                      </strong>
                      <span className="text-[#5B21B6] dark:text-[#C4B5FD]">
                        {requestRecord.requesterCallsign}
                      </span>
                      <span className="text-slate-500">· {requestRecord.requesterEmail}</span>
                    </div>
                    <p className="text-[var(--text-main)] leading-relaxed whitespace-pre-wrap">
                      {requestRecord.reason}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setIsEditingPending(true)}
                      className="px-3 py-1.5 border-2 border-[#5B21B6] bg-white dark:bg-[#080E22] text-[#5B21B6] dark:text-[#DDD6FE] hover:bg-[#5B21B6] hover:text-white font-pixel text-xs font-bold transition-colors"
                    >
                      Chỉnh Sửa Lời Nhắn
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleWithdraw}
                      className="px-3 py-1.5 border border-[#E11D48] text-[#E11D48] hover:bg-[#E11D48] hover:text-white font-pixel text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>Thu Hồi Yêu Cầu</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Rejected Notice */}
              {requestStatus === 'rejected' && requestRecord && (
                <div className="p-3.5 border-2 border-[#E11D48] bg-rose-50 dark:bg-rose-950/30 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-pixel text-sm font-bold text-[#E11D48]">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>Yêu cầu trước đó chưa được duyệt</span>
                  </div>
                  {requestRecord.ownerReply ? (
                    <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                      <strong>Phản hồi từ Chủ Quán:</strong> {requestRecord.ownerReply}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      Bạn có thể bổ sung thêm thông tin hoặc lời nhắn rõ hơn rồi gửi lại yêu cầu bên dưới.
                    </p>
                  )}
                </div>
              )}

              {/* State 5: Request Submission / Edit Form */}
              {showSubmissionForm && (
                <form
                  onSubmit={handleSubmit}
                  className="p-4 border-2 border-[var(--border)] bg-[var(--bg-sub)] space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-dashed border-[var(--border)]">
                    <span className="font-tech text-[11px] font-bold text-[#5B21B6] dark:text-[#C4B5FD]">
                      EMAIL GOOGLE XÁC THỰC:
                    </span>
                    <span className="px-2 py-0.5 bg-white dark:bg-[#080E22] border border-[#7C3AED] font-tech text-[11px] font-bold text-[var(--text-main)]">
                      {verifiedEmail}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="dw-req-name"
                        className="block font-sans text-xs font-bold mb-1"
                      >
                        Tên Hiển Thị / Biệt Danh *
                      </label>
                      <input
                        id="dw-req-name"
                        type="text"
                        maxLength={50}
                        value={requesterName}
                        onChange={(e) => setRequesterName(e.target.value)}
                        placeholder="Ví dụ: Hạ Vũ, Khách Bộ Hành..."
                        className="w-full px-3 py-2 text-xs sm:text-sm bg-white dark:bg-[#080E22] border-2 border-[var(--border)] focus:border-[#7C3AED] focus:outline-none"
                      />
                      {formErrors.requesterName && (
                        <p className="mt-1 text-xs text-[#E11D48]">{formErrors.requesterName}</p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="dw-req-callsign"
                        className="block font-sans text-xs font-bold mb-1"
                      >
                        Mã Tín Hiệu (Callsign) *
                      </label>
                      <input
                        id="dw-req-callsign"
                        type="text"
                        maxLength={32}
                        value={requesterCallsign}
                        onChange={(e) => setRequesterCallsign(e.target.value)}
                        onBlur={() =>
                          setRequesterCallsign((prev) =>
                            normalizeCallsign(prev, `passerby_${user!.uid.slice(0, 4)}`)
                          )
                        }
                        placeholder="@ten_tin_hieu"
                        className="w-full px-3 py-2 font-tech text-xs sm:text-sm bg-white dark:bg-[#080E22] border-2 border-[var(--border)] focus:border-[#7C3AED] focus:outline-none"
                      />
                      {formErrors.requesterCallsign && (
                        <p className="mt-1 text-xs text-[#E11D48]">
                          {formErrors.requesterCallsign}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="dw-req-reason" className="font-sans text-xs font-bold">
                        Lý Do / Lời Nhắn Gửi Chủ Quán *
                      </label>
                      <span className="font-tech text-[10px] text-[var(--text-muted)] tabular-nums">
                        {reason.trim().length}/400 (tối thiểu 10)
                      </span>
                    </div>
                    <textarea
                      id="dw-req-reason"
                      rows={4}
                      maxLength={400}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Giới thiệu ngắn về bạn hoặc lý do bạn muốn truy cập phân khu Kẻ Dệt Mộng (ví dụ: bạn từ nhóm nào, biệt danh quen biết với Chủ Quán...)"
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-white dark:bg-[#080E22] border-2 border-[var(--border)] focus:border-[#7C3AED] focus:outline-none resize-y"
                    />
                    {formErrors.reason && (
                      <p className="mt-1 text-xs text-[#E11D48]">{formErrors.reason}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {isEditingPending && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingPending(false);
                          setReason(requestRecord?.reason || '');
                        }}
                        className="px-3.5 py-2 border border-[var(--border)] text-xs font-pixel font-bold hover:border-[#E11D48]"
                      >
                        Hủy Sửa
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="px-4 py-2 bg-[#5B21B6] hover:bg-[#4C1D95] text-white border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] disabled:opacity-60 font-pixel text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors"
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>
                        {requestStatus === 'rejected'
                          ? 'GỬI LẠI YÊU CẦU DỆT MỘNG'
                          : isEditingPending
                            ? 'CẬP NHẬT YÊU CẦU'
                            : 'GỬI YÊU CẦU CẤP QUYỀN DỆT MỘNG'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
