"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { formatTimeAgo } from "@/lib/format";
import { AppNotification, NotificationPriority, UserProfile } from "@/types";
import ColoredAmountText from "@/components/ColoredAmountText";
import ConfirmModal from "@/components/ConfirmModal";
import LoadingState from "@/components/LoadingState";
import NotificationDetailModal from "@/components/NotificationDetailModal";
import SwipeableRow from "@/components/SwipeableRow";

interface NotificationsViewProps {
  notifications: AppNotification[];
  usersList: UserProfile[];
  loadingNotifs?: boolean;
  onSendNotification: (payload: {
    title: string;
    body: string;
    targetUserId: string;
    targetUserName?: string;
    priority: NotificationPriority;
  }) => Promise<{ ok: boolean; message: string }>;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDeleteNotification: (id: string) => Promise<void>;
  onDeleteAllNotifications: () => Promise<void>;
  onNotify?: (title: string, body: string, variant?: "info" | "success" | "error") => void;
}

const PRIORITY_BADGE: Record<NotificationPriority, { label: string; classes: string }> = {
  normal: { label: "Thông thường", classes: "bg-slate-100 text-slate-600" },
  important: { label: "Quan trọng", classes: "bg-amber-100 text-amber-800" },
  urgent: { label: "Khẩn cấp", classes: "bg-rose-100 text-rose-700" },
};

export default function NotificationsView({
  notifications,
  usersList,
  loadingNotifs = false,
  onSendNotification,
  onMarkRead,
  onMarkAllRead,
  onDeleteNotification,
  onDeleteAllNotifications,
  onNotify,
}: NotificationsViewProps) {
  const { user } = useAuth();
  const isAdminOrSuper = user?.role === "super_admin" || user?.role === "admin";
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [targetUserId, setTargetUserId] = useState("all");
  const [priority, setPriority] = useState<NotificationPriority>("normal");
  const [sending, setSending] = useState(false);
  const [confirmDeleteNotif, setConfirmDeleteNotif] = useState<AppNotification | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [processingBulk, setProcessingBulk] = useState(false);
  const [visibleCount, setVisibleCount] = useState(20);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [detailNotif, setDetailNotif] = useState<AppNotification | null>(null);
  const [openSwipedNotifId, setOpenSwipedNotifId] = useState<string | null>(null);

  const unreadCount = user
    ? notifications.filter((n) => !n.readBy.includes(user.uid)).length
    : 0;

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || visibleCount >= notifications.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(notifications.length, prev + 20));
        }
      },
      { rootMargin: "120px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleCount, notifications.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSending(true);
    try {
      const targetUser = usersList.find((u) => u.uid === targetUserId);
      const res = await onSendNotification({
        title,
        body,
        targetUserId,
        targetUserName:
          targetUserId === "all" ? "Tất cả người dùng" : targetUser?.displayName || "Người dùng",
        priority,
      });
      onNotify?.(
        res.ok ? "Đã gửi thông báo" : "Lỗi gửi thông báo",
        res.message,
        res.ok ? "success" : "error"
      );
      setTitle("");
      setBody("");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-5">
      <div className={`grid grid-cols-1 ${isAdminOrSuper ? "lg:grid-cols-3" : ""} gap-3 sm:gap-5`}>
        {/* Form Bắn thông báo (chỉ Super Admin / Admin) */}
        {isAdminOrSuper && (
          <form
            onSubmit={handleSend}
            className="relative overflow-hidden app-card bg-gradient-to-tr from-violet-50/45 via-white to-brand-50/50 p-3.5 sm:p-5 space-y-3 sm:space-y-4 h-fit"
          >
            <div className="pointer-events-none absolute -left-8 -bottom-8 w-32 h-32 rounded-full bg-violet-400/15" />
            <div className="pointer-events-none absolute right-4 top-4 w-10 h-10 rounded-2xl rotate-12 bg-brand-300/20" />
            <h3 className="relative z-10 !mt-0 font-bold text-slate-900 text-base flex items-center gap-2">
              <i className="fi fi-rr-paper-plane text-brand-600" />
              <span>Bắn thông báo</span>
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Người nhận</label>
              <select
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                className="app-select"
              >
                <option value="all">Tất cả ({usersList.length})</option>
                {usersList.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} ({u.email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mức độ</label>
              <div className="grid grid-cols-3 gap-2">
                {(["normal", "important", "urgent"] as NotificationPriority[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`min-h-[44px] py-2 px-2 rounded-2xl border text-xs font-semibold transition-all ${priority === p
                        ? "border-brand-600 bg-brand-50 text-brand-700"
                        : "border-slate-200 bg-slate-50 text-slate-600"
                      }`}
                  >
                    {PRIORITY_BADGE[p].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Tiêu đề</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Nhập tiêu đề..."
                className="app-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nội dung</label>
              <textarea
                required
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Nhập nội dung thông báo..."
                className="app-input resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="app-btn-primary"
            >
              <i className="fi fi-rr-paper-plane text-sm" />
              <span>{sending ? "Đang gửi..." : "Gửi thông báo"}</span>
            </button>
          </form>
        )}

        {/* Danh sách thông báo đã nhận / đã gửi */}
        <div className={`relative overflow-hidden ${isAdminOrSuper ? "lg:col-span-2" : ""} app-card bg-gradient-to-bl from-sky-50/45 via-white to-indigo-50/40 p-3.5 sm:p-6`}>
          <div className="pointer-events-none absolute -right-10 -bottom-10 w-36 h-36 rounded-full bg-sky-400/15" />
          <div className="pointer-events-none absolute left-1/2 -top-8 w-20 h-20 rounded-full border border-indigo-200/50" />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="font-bold text-slate-900 text-base">
              Hộp thư thông báo ({notifications.length})
            </h3>
            {notifications.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={unreadCount === 0 || processingBulk}
                  onClick={async () => {
                    setProcessingBulk(true);
                    try {
                      await onMarkAllRead();
                    } finally {
                      setProcessingBulk(false);
                    }
                  }}
                  className="p-1.5 rounded-lg text-brand-600 hover:text-brand-700 text-sm font-semibold flex items-center justify-center disabled:opacity-40 transition-colors"
                  title="Đánh dấu đã đọc tất cả"
                  aria-label="Đánh dấu đã đọc tất cả"
                >
                  <i className="fi fi-rr-check-double text-sm" />
                </button>
                <button
                  type="button"
                  disabled={processingBulk}
                  onClick={() => setConfirmDeleteAll(true)}
                  className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 text-sm font-semibold flex items-center justify-center disabled:opacity-40 transition-colors"
                  title="Xóa tất cả thông báo"
                  aria-label="Xóa tất cả thông báo"
                >
                  <i className="fi fi-rr-trash text-sm" />
                </button>
              </div>
            )}
          </div>

          {loadingNotifs ? (
            <LoadingState label="Đang tải thông báo..." />
          ) : notifications.length === 0 ? (
            <div className="py-12 px-4 flex flex-col items-center justify-center gap-3 text-center text-slate-400">
              <i className="fi fi-rr-bell-slash text-3xl leading-none text-slate-300" />
              <p className="text-sm">Chưa có thông báo nào.</p>
            </div>
          ) : (
            <>
              <div className="relative z-10 bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-200/80 overflow-hidden">
                {notifications.slice(0, visibleCount).map((n) => {
                  const isRead = user ? n.readBy.includes(user.uid) : true;
                  const badge = PRIORITY_BADGE[n.priority] || PRIORITY_BADGE.normal;
                  const iconColors =
                    n.priority === "urgent"
                      ? "bg-rose-100 text-rose-600"
                      : n.priority === "important"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-brand-100 text-brand-600";
                  return (
                    <SwipeableRow
                      key={n.id}
                      isOpen={openSwipedNotifId === n.id}
                      onOpenChange={(open) => setOpenSwipedNotifId(open ? n.id : null)}
                      onSelect={() => {
                        if (!isRead) onMarkRead(n.id);
                        setDetailNotif(n);
                      }}
                      onImmediateDelete={async () => {
                        await onDeleteNotification(n.id);
                        setOpenSwipedNotifId((prev) => (prev === n.id ? null : prev));
                      }}
                      deleteAriaLabel="Xóa thông báo ngay"
                      contentClassName={`px-3.5 py-2.5 cursor-pointer transition-colors flex items-center gap-3 ${isRead
                        ? "bg-white hover:bg-slate-50"
                        : "bg-brand-50/45 hover:bg-brand-50/75"
                        }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconColors}`}
                      >
                        <i className="fi fi-sr-bell-ring text-sm" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {!isRead && <span className="w-2 h-2 rounded-full bg-brand-600 shrink-0" />}
                            <h4 className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                              <ColoredAmountText text={n.title} />
                            </h4>
                            {n.priority !== "normal" && (
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${badge.classes}`}>
                                {badge.label}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400 shrink-0">
                            {formatTimeAgo(n.createdAt)}
                          </span>
                        </div>
                        {n.body && (
                          <p className="text-xs text-slate-500 truncate mt-0.5">
                            {n.body}
                          </p>
                        )}
                      </div>
                    </SwipeableRow>
                  );
                })}
              </div>
              {visibleCount < notifications.length && (
                <div ref={loadMoreRef} className="py-3 text-center text-xs text-slate-400">
                  Đang tải thêm ({visibleCount}/{notifications.length})...
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <NotificationDetailModal
        notification={detailNotif}
        onClose={() => setDetailNotif(null)}
      />

      <ConfirmModal
        open={Boolean(confirmDeleteNotif)}
        title="Xác nhận xóa thông báo"
        message={
          confirmDeleteNotif
            ? `Bạn có chắc muốn xóa thông báo "${confirmDeleteNotif.title}"?`
            : ""
        }
        onCancel={() => setConfirmDeleteNotif(null)}
        onConfirm={async () => {
          if (confirmDeleteNotif) {
            await onDeleteNotification(confirmDeleteNotif.id);
            setConfirmDeleteNotif(null);
          }
        }}
      />

      <ConfirmModal
        open={confirmDeleteAll}
        title="Xóa toàn bộ thông báo"
        message={`Bạn có chắc muốn xóa toàn bộ ${notifications.length} thông báo hiện có?`}
        onCancel={() => setConfirmDeleteAll(false)}
        onConfirm={async () => {
          setConfirmDeleteAll(false);
          setProcessingBulk(true);
          try {
            await onDeleteAllNotifications();
          } finally {
            setProcessingBulk(false);
          }
        }}
      />
    </div>
  );
}
