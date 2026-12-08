import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Inbox,
  Loader2,
  Moon,
  PauseCircle,
  PlayCircle,
  Search,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import type { DreamweaverAccessRequest, DreamweaverGrant } from '../types';
import { validateDreamweaverGrantInput } from '../utils/archiveLogic';

interface OwnerDreamweaverManagerProps {
  grants: DreamweaverGrant[];
  requests: DreamweaverAccessRequest[];
  dreamweaverEntityCount: number;
  onGrant: (input: { email: string; displayName?: string; note?: string }) => Promise<void>;
  onToggleActive: (email: string, active: boolean) => Promise<void>;
  onRevoke: (email: string) => Promise<void>;
  onReviewRequest: (
    request: DreamweaverAccessRequest,
    decision: 'approved' | 'rejected',
    ownerReply?: string
  ) => Promise<void>;
  onDeleteRequest: (targetUserId: string) => Promise<void>;
}

export const OwnerDreamweaverManager: React.FC<OwnerDreamweaverManagerProps> = ({
  grants,
  requests,
  dreamweaverEntityCount,
  onGrant,
  onToggleActive,
  onRevoke,
  onReviewRequest,
  onDeleteRequest,
}) => {
  const [emailInput, setEmailInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [requestFilter, setRequestFilter] = useState<'pending' | 'all'>('pending');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeCount = useMemo(() => grants.filter((g) => g.active).length, [grants]);
  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === 'pending'),
    [requests]
  );

  const visibleRequests = useMemo(() => {
    if (requestFilter === 'pending') return pendingRequests;
    return requests;
  }, [requests, pendingRequests, requestFilter]);

  const filteredGrants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return grants;
    return grants.filter(
      (g) =>
        g.email.toLowerCase().includes(q) ||
        (g.displayName || '').toLowerCase().includes(q) ||
        (g.note || '').toLowerCase().includes(q)
    );
  }, [grants, searchQuery]);

  const handleSubmitGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);

    const check = validateDreamweaverGrantInput({
      email: emailInput,
      displayName: displayNameInput,
      note: noteInput,
    });
    if (!check.valid) {
      setFormErrors(check.errors);
      return;
    }

    setFormErrors({});
    setBusyKey('grant-form');
    try {
      await onGrant({
        email: check.normalizedEmail,
        displayName: displayNameInput.trim() || undefined,
        note: noteInput.trim() || undefined,
      });
      setStatusMsg(`Đã cấp quyền Kẻ Dệt Mộng cho tài khoản ${check.normalizedEmail}.`);
      setEmailInput('');
      setDisplayNameInput('');
      setNoteInput('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể cấp quyền Kẻ Dệt Mộng lúc này.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleReview = async (
    req: DreamweaverAccessRequest,
    decision: 'approved' | 'rejected'
  ) => {
    setBusyKey(`review:${req.userId}:${decision}`);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const reply = (replyDrafts[req.userId] ?? req.ownerReply ?? '').trim();
      await onReviewRequest(req, decision, reply || undefined);
      setStatusMsg(
        decision === 'approved'
          ? `Đã duyệt & cấp quyền Kẻ Dệt Mộng cho ${req.requesterEmail}.`
          : `Đã từ chối yêu cầu của ${req.requesterEmail}.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể xử lý yêu cầu Kẻ Dệt Mộng.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteReq = async (req: DreamweaverAccessRequest) => {
    setBusyKey(`del-req:${req.userId}`);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onDeleteRequest(req.userId);
      setStatusMsg(`Đã xóa bản ghi yêu cầu của ${req.requesterEmail}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa yêu cầu.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggle = async (grant: DreamweaverGrant) => {
    setBusyKey(`toggle:${grant.email}`);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onToggleActive(grant.email, !grant.active);
      setStatusMsg(
        !grant.active
          ? `Đã kích hoạt lại quyền Kẻ Dệt Mộng cho ${grant.email}.`
          : `Đã tạm khóa quyền Kẻ Dệt Mộng của ${grant.email}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái quyền.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRevoke = async (grant: DreamweaverGrant) => {
    setBusyKey(`revoke:${grant.email}`);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onRevoke(grant.email);
      setStatusMsg(`Đã thu hồi quyền Kẻ Dệt Mộng của ${grant.email}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể thu hồi quyền.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Summary Header */}
      <div className="p-3.5 border-2 border-[#6D28D9] bg-[#F5F3FF] dark:bg-[#140B2E] space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-pixel text-base font-bold text-[#5B21B6] dark:text-[#DDD6FE]">
            <Moon className="w-4 h-4 text-[#7C3AED] dark:text-[#C4B5FD]" />
            <span>QUẢN LÝ QUYỀN KẺ DỆT MỘNG (DREAMWEAVER ACCESS)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-tech text-[11px] font-bold">
            {pendingRequests.length > 0 && (
              <span className="px-2 py-0.5 bg-[#E11D48] text-white">
                {pendingRequests.length} yêu cầu chờ duyệt
              </span>
            )}
            <span className="px-2 py-0.5 bg-[#5B21B6] text-white">
              {activeCount} đang hoạt động
            </span>
            <span className="px-2 py-0.5 border border-[#7C3AED] text-[#5B21B6] dark:text-[#DDD6FE]">
              {dreamweaverEntityCount} hồ sơ Kẻ Dệt Mộng
            </span>
          </div>
        </div>
        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          Các hồ sơ được lưu ở chế độ <strong>Kẻ Dệt Mộng</strong> bị ẩn hoàn toàn khỏi khách công khai trên máy chủ. Bạn có thể <strong>duyệt yêu cầu gửi tới</strong> bên dưới hoặc nhập thủ công <strong>Email Google</strong> để cấp quyền ngay lập tức.
        </p>
      </div>

      {/* Global Feedback Banners */}
      {statusMsg && (
        <div className="p-2.5 border-2 border-[#5B21B6] bg-[#F5F3FF] dark:bg-[#1E103C] text-xs text-[#5B21B6] dark:text-[#DDD6FE] flex items-center gap-1.5 font-sans font-semibold">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 border-2 border-[#E11D48] bg-rose-50 dark:bg-rose-950/40 text-xs text-[#E11D48] font-sans">
          {errorMsg}
        </div>
      )}

      {/* Incoming Dreamweaver Access Requests Queue */}
      <div className="p-4 border-2 border-[#6D28D9] bg-white dark:bg-[#080C22] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-pixel text-sm font-bold text-[#5B21B6] dark:text-[#DDD6FE] flex items-center gap-1.5">
            <Inbox className="w-4 h-4 text-[#E11D48]" />
            <span>HỘP THƯ YÊU CẦU CẤP QUYỀN DỆT MỘNG ({requests.length})</span>
          </div>

          <div className="inline-flex border border-[#6D28D9] bg-[#F5F3FF] dark:bg-[#140B2E]">
            <button
              type="button"
              onClick={() => setRequestFilter('pending')}
              className={`px-2.5 py-1 font-tech text-[11px] font-bold transition-colors ${
                requestFilter === 'pending'
                  ? 'bg-[#5B21B6] text-white'
                  : 'text-[#5B21B6] dark:text-[#DDD6FE] hover:bg-[#EDE9FE] dark:hover:bg-[#1E103C]'
              }`}
            >
              Chờ duyệt ({pendingRequests.length})
            </button>
            <button
              type="button"
              onClick={() => setRequestFilter('all')}
              className={`px-2.5 py-1 font-tech text-[11px] font-bold transition-colors ${
                requestFilter === 'all'
                  ? 'bg-[#5B21B6] text-white'
                  : 'text-[#5B21B6] dark:text-[#DDD6FE] hover:bg-[#EDE9FE] dark:hover:bg-[#1E103C]'
              }`}
            >
              Tất cả ({requests.length})
            </button>
          </div>
        </div>

        {visibleRequests.length === 0 ? (
          <div className="p-4 border border-dashed border-slate-300 dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#050814] text-center text-xs text-slate-500 dark:text-slate-400">
            {requestFilter === 'pending'
              ? 'Hiện không có yêu cầu xin cấp quyền Kẻ Dệt Mộng nào đang chờ duyệt.'
              : 'Chưa có yêu cầu xin cấp quyền Kẻ Dệt Mộng nào được gửi tới.'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleRequests.map((req) => {
              const isBusy =
                busyKey === `review:${req.userId}:approved` ||
                busyKey === `review:${req.userId}:rejected` ||
                busyKey === `del-req:${req.userId}`;
              const replyValue = replyDrafts[req.userId] ?? req.ownerReply ?? '';

              return (
                <div
                  key={req.userId}
                  className={`p-3 border-2 space-y-2.5 ${
                    req.status === 'pending'
                      ? 'border-[#7C3AED] bg-[#FAF5FF] dark:bg-[#140B2E]'
                      : req.status === 'approved'
                        ? 'border-emerald-600/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#050814]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-sans text-xs font-bold text-[#070B19] dark:text-white">
                          {req.requesterName}
                        </span>
                        <span className="font-tech text-[11px] font-bold text-[#5B21B6] dark:text-[#C4B5FD]">
                          {req.requesterCallsign}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 font-tech text-[10px] font-bold inline-flex items-center gap-1 ${
                            req.status === 'pending'
                              ? 'bg-amber-500 text-white'
                              : req.status === 'approved'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-[#E11D48] text-white'
                          }`}
                        >
                          {req.status === 'pending' ? (
                            <>
                              <Clock className="w-3 h-3" />
                              CHỜ DUYỆT
                            </>
                          ) : req.status === 'approved' ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              ĐÃ DUYỆT
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3" />
                              TỪ CHỐI
                            </>
                          )}
                        </span>
                      </div>
                      <div className="font-tech text-[11px] text-slate-600 dark:text-slate-300 break-all">
                        {req.requesterEmail} · Gửi lúc{' '}
                        {new Date(req.submittedAt).toLocaleString('vi-VN')}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteReq(req)}
                      aria-label={`Xóa yêu cầu của ${req.requesterEmail}`}
                      className="p-1.5 border border-slate-300 dark:border-slate-700 text-slate-500 hover:border-[#E11D48] hover:text-[#E11D48] transition-colors disabled:opacity-50"
                      title="Xóa bản ghi yêu cầu này"
                    >
                      {busyKey === `del-req:${req.userId}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <p className="p-2.5 bg-white dark:bg-[#080E22] border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {req.reason}
                  </p>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      maxLength={300}
                      value={replyValue}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [req.userId]: e.target.value }))
                      }
                      placeholder="Phản hồi tùy chọn cho người gửi (hoặc ghi chú cấp quyền)..."
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-[#050814] border border-slate-300 dark:border-slate-700 focus:border-[#7C3AED] focus:outline-none"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReview(req, 'approved')}
                        className="px-3 py-1.5 bg-[#5B21B6] hover:bg-[#4C1D95] text-white border border-[#070B19] font-pixel text-[11px] font-bold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                      >
                        {busyKey === `review:${req.userId}:approved` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Check className="w-3 h-3" />
                        )}
                        <span>Duyệt &amp; Cấp Quyền</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReview(req, 'rejected')}
                        className="px-3 py-1.5 border border-[#E11D48] text-[#E11D48] hover:bg-[#E11D48] hover:text-white font-pixel text-[11px] font-bold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                      >
                        {busyKey === `review:${req.userId}:rejected` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        <span>Từ Chối</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Grant Role Form */}
      <form
        onSubmit={handleSubmitGrant}
        className="p-4 border-2 border-[#070B19] dark:border-[#7C3AED] bg-[#F8FAFC] dark:bg-[#050814] space-y-3"
      >
        <div className="font-pixel text-sm font-bold text-[#070B19] dark:text-white flex items-center gap-1.5">
          <UserPlus className="w-4 h-4 text-[#7C3AED] dark:text-[#C4B5FD]" />
          <span>CẤP QUYỀN KẺ DỆT MỘNG THỦ CÔNG THEO EMAIL GOOGLE</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <label
              htmlFor="dw-email-input"
              className="block font-sans text-xs font-bold mb-1"
            >
              Email Tài Khoản Google *
            </label>
            <input
              id="dw-email-input"
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="nguoidung@gmail.com"
              className="w-full px-3 py-2 font-tech text-xs bg-white dark:bg-[#080E22] border-2 border-slate-300 dark:border-slate-700 focus:border-[#7C3AED] focus:outline-none"
            />
            {formErrors.email && (
              <p className="mt-1 text-xs text-[#E11D48] font-sans">{formErrors.email}</p>
            )}
          </div>

          <div className="sm:col-span-6">
            <label
              htmlFor="dw-name-input"
              className="block font-sans text-xs font-bold mb-1"
            >
              Tên Gợi Nhớ / Biệt Danh (Tùy chọn)
            </label>
            <input
              id="dw-name-input"
              type="text"
              maxLength={60}
              value={displayNameInput}
              onChange={(e) => setDisplayNameInput(e.target.value)}
              placeholder="Ví dụ: Hạ Vũ, Khách quen đợt 1..."
              className="w-full px-3 py-2 text-xs bg-white dark:bg-[#080E22] border-2 border-slate-300 dark:border-slate-700 focus:border-[#7C3AED] focus:outline-none"
            />
            {formErrors.displayName && (
              <p className="mt-1 text-xs text-[#E11D48] font-sans">{formErrors.displayName}</p>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="dw-note-input"
              className="block font-sans text-xs font-bold mb-1"
            >
              Ghi Chú Nội Bộ (Tùy chọn)
            </label>
            <input
              id="dw-note-input"
              type="text"
              maxLength={200}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Ví dụ: Nhóm test cốt truyện kín, bạn thân..."
              className="w-full px-3 py-2 text-xs bg-white dark:bg-[#080E22] border border-slate-300 dark:border-slate-700 focus:border-[#7C3AED] focus:outline-none"
            />
            {formErrors.note && (
              <p className="mt-1 text-xs text-[#E11D48] font-sans">{formErrors.note}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={busyKey === 'grant-form'}
            className="px-4 py-2 bg-[#5B21B6] hover:bg-[#4C1D95] text-white border-2 border-[#070B19] shadow-[3px_3px_0px_#070B19] disabled:opacity-60 font-pixel text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            {busyKey === 'grant-form' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            <span>CẤP QUYỀN KẺ DỆT MỘNG</span>
          </button>
        </div>
      </form>

      {/* Granted Accounts List */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-tech text-xs font-bold text-slate-700 dark:text-slate-300">
            DANH SÁCH TÀI KHOẢN KẺ DỆT MỘNG ({grants.length})
          </div>

          {grants.length > 0 && (
            <div className="relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Lọc theo email hoặc tên..."
                className="w-full pl-8 pr-3 py-1.5 font-tech text-xs bg-white dark:bg-[#050814] border border-slate-300 dark:border-slate-700"
              />
            </div>
          )}
        </div>

        {filteredGrants.length === 0 ? (
          <div className="p-6 border-2 border-dashed border-slate-300 dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#050814] text-center space-y-1.5">
            <div className="font-pixel text-base font-bold text-[#5B21B6] dark:text-[#C4B5FD]">
              {grants.length === 0
                ? 'CHƯA CÓ TÀI KHOẢN KẺ DỆT MỘNG NÀO'
                : 'KHÔNG TÌM THẤY TÀI KHOẢN PHÙ HỢP'}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {grants.length === 0
                ? 'Nhập email Google ở khung phía trên để cấp quyền Kẻ Dệt Mộng cho thành viên đầu tiên.'
                : 'Thử xóa từ khóa tìm kiếm để xem toàn bộ danh sách.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredGrants.map((grant) => {
              const isBusy =
                busyKey === `toggle:${grant.email}` || busyKey === `revoke:${grant.email}`;
              return (
                <div
                  key={grant.email}
                  className={`p-3 border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    grant.active
                      ? 'border-[#6D28D9] bg-white dark:bg-[#0B1028]'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#050814] opacity-80'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-tech text-xs font-bold text-[#070B19] dark:text-white break-all">
                        {grant.email}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 font-tech text-[10px] font-bold ${
                          grant.active
                            ? 'bg-[#5B21B6] text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {grant.active ? '✦ ĐANG CÓ QUYỀN' : 'ĐANG TẠM KHÓA'}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {grant.displayName && <strong className="font-semibold">{grant.displayName}</strong>}
                      {grant.note && <span className="text-slate-500 dark:text-slate-400">· {grant.note}</span>}
                      <span className="font-tech text-[10px] text-slate-400">
                        Cập nhật {new Date(grant.updatedAt).toLocaleDateString('vi-VN')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggle(grant)}
                      className={`px-2.5 py-1.5 border font-pixel text-[11px] font-bold inline-flex items-center gap-1 transition-colors disabled:opacity-50 ${
                        grant.active
                          ? 'border-amber-600 text-amber-700 dark:text-amber-300 hover:bg-amber-600 hover:text-white'
                          : 'border-[#5B21B6] bg-[#5B21B6] text-white hover:bg-[#4C1D95]'
                      }`}
                    >
                      {busyKey === `toggle:${grant.email}` ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : grant.active ? (
                        <PauseCircle className="w-3 h-3" />
                      ) : (
                        <PlayCircle className="w-3 h-3" />
                      )}
                      <span>{grant.active ? 'Tạm Khóa' : 'Kích Hoạt'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRevoke(grant)}
                      aria-label={`Thu hồi quyền Kẻ Dệt Mộng của ${grant.email}`}
                      className="px-2.5 py-1.5 border border-[#E11D48] text-[#E11D48] hover:bg-[#E11D48] hover:text-white font-pixel text-[11px] font-bold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                    >
                      {busyKey === `revoke:${grant.email}` ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3" />
                      )}
                      <span>Thu Hồi</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
