"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { formatTimeAgo } from "@/lib/format";
import { AppNotification, NotificationPriority, UserProfile } from "@/types";
import ConfirmModal from "@/components/ConfirmModal";
import LoadingState from "@/components/LoadingState";
import NotificationDetailModal from "@/components/NotificationDetailModal";
import SwipeableRow from "@/components/SwipeableRow";

interface NotificationsViewProps {
  notifications: AppNotification[];
  usersList: UserProfile[];
  loadingNotifs?: boolean;
  pushStatus: "idle" | "enabled" | "denied" | "unsupported";
  onEnablePush: () => Promise<{ ok: boolean; message: string }>;
  onDisablePush: () => Promise<{ ok: boolean; message: string }>;
  onSendNotification: (payload: {
    title: string;
    body: string;
    targetUserId: string;
    targetUserName?: string;
    priority: NotificationPriority;
  }) => Promise<{ ok: boolean; message: string }>;
  onMarkRead: (id: string) => Promise<void>;
  onDeleteNotification: (id: string) => Promise<void>;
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
  pushStatus,
  onEnablePush,
  onDisablePush,
  onSendNotification,
  onMarkRead,
  onDeleteNotification,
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
  const [detailNotif, setDetailNotif] = useState<AppNotification | null>(null);
  const [openSwipedNotifId, setOpenSwipedNotifId] = useState<string | null>(null);

  const handleTogglePush = async () => {
    if (pushStatus === "enabled") {
      await onDisablePush();
    } else {
      await onEnablePush();
    }
  };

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
      {/* Công tắc Bật/Tắt nhận thông báo */}
      <div className="flex items-center justify-end">
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <button
            onClick={handleTogglePush}
            disabled={pushStatus === "unsupported"}
            className={`min-h-[48px] flex-1 sm:flex-none inline-flex items-center justify-center gap-3 px-5 py-3 rounded-2xl text-sm sm:text-base font-semibold transition-all active:scale-[0.98] ${
              pushStatus === "enabled"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                : "bg-white text-slate-800 border border-slate-300 hover:bg-slate-50"
            }`}
          >
            <i className={`fi ${pushStatus === "enabled" ? "fi-sr-bell-ring text-emerald-600" : "fi-rr-bell-slash text-slate-500"} text-base`} />
            <span>
              {pushStatus === "enabled"
                ? "Nhận thông báo: Đang bật"
                : pushStatus === "denied"
                ? "Trình duyệt chặn thông báo"
                : "Nhận thông báo: Đang tắt"}
            </span>
            <span
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                pushStatus === "enabled" ? "bg-emerald-500" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  pushStatus === "enabled" ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </span>
          </button>
        </div>
      </div>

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
                  className={`min-h-[44px] py-2 px-2 rounded-2xl border text-xs font-semibold transition-all ${
                    priority === p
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
          <h3 className="relative z-10 font-bold text-slate-900 text-base mb-4">
            Hộp thư thông báo ({notifications.length})
          </h3>

          {loadingNotifs ? (
            <LoadingState label="Đang tải thông báo..." />
          ) : notifications.length === 0 ? (
            <div className="py-12 px-4 flex flex-col items-center justify-center gap-3 text-center text-slate-400">
              <i className="fi fi-rr-bell-slash text-3xl leading-none text-slate-300" />
              <p className="text-sm">Chưa có thông báo nào.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => {
                const isRead = user ? n.readBy.includes(user.uid) : true;
                const badge = PRIORITY_BADGE[n.priority] || PRIORITY_BADGE.normal;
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
                    containerClassName="rounded-2xl"
                    contentClassName={`p-4 rounded-2xl border transition-all cursor-pointer ${
                      isRead
                        ? "bg-white border-slate-100"
                        : "bg-brand-50 border-brand-200 shadow-xs"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        {!isRead && <span className="w-2 h-2 rounded-full bg-brand-600" />}
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${badge.classes}`}>
                          {badge.label}
                        </span>
                        <span className="text-xs text-slate-500">
                          Từ <strong>{n.senderName}</strong> →{" "}
                          {n.targetUserId === "all" ? "Tất cả" : n.targetUserName || "Bạn"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-400">{formatTimeAgo(n.createdAt)}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteNotif(n);
                          }}
                          className="p-1.5 rounded-xl text-slate-400 hover:text-lunar-600 hover:bg-lunar-50 transition-colors"
                          title="Xóa thông báo"
                        >
                          <i className="fi fi-rr-trash text-sm" />
                        </button>
                      </div>
                    </div>

                    <h4 className="font-bold text-slate-900 text-sm sm:text-base">{n.title}</h4>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">{n.body}</p>

                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <i className={`fi ${n.pushSent ? "fi-sr-check-circle text-emerald-500" : "fi-rr-bell"}`} />
                        {n.pushSent ? "Đã gửi FCM Push" : "Thông báo In-App"}
                      </span>
                      {!isRead && <span className="text-brand-600 font-semibold">Nhấn để đánh dấu đã đọc</span>}
                    </div>
                  </SwipeableRow>
                );
              })}
            </div>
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
    </div>
  );
}
