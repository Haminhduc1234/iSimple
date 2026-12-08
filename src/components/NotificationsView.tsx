"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { formatTimeAgo } from "@/lib/format";
import { AppNotification, NotificationPriority, UserProfile } from "@/types";

interface NotificationsViewProps {
  notifications: AppNotification[];
  usersList: UserProfile[];
  pushStatus: "idle" | "enabled" | "denied" | "unsupported";
  onEnablePush: () => Promise<{ ok: boolean; message: string }>;
  onSendNotification: (payload: {
    title: string;
    body: string;
    targetUserId: string;
    targetUserName?: string;
    priority: NotificationPriority;
  }) => Promise<{ ok: boolean; message: string }>;
  onMarkRead: (id: string) => Promise<void>;
}

const PRIORITY_BADGE: Record<NotificationPriority, { label: string; classes: string }> = {
  normal: { label: "Thông thường", classes: "bg-slate-100 text-slate-600" },
  important: { label: "Quan trọng", classes: "bg-amber-100 text-amber-800" },
  urgent: { label: "Khẩn cấp", classes: "bg-rose-100 text-rose-700" },
};

export default function NotificationsView({
  notifications,
  usersList,
  pushStatus,
  onEnablePush,
  onSendNotification,
  onMarkRead,
}: NotificationsViewProps) {
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [targetUserId, setTargetUserId] = useState("all");
  const [priority, setPriority] = useState<NotificationPriority>("normal");
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleEnablePush = async () => {
    const res = await onEnablePush();
    setStatusMsg(res.message);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSending(true);
    setStatusMsg(null);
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
      setStatusMsg(res.message);
      setTitle("");
      setBody("");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Nút bật Web Push */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Trung tâm Thông báo</h2>
          <p className="text-sm text-slate-500">
            Bắn thông báo tới toàn bộ hoặc từng user qua In-App & Firebase Cloud Messaging
          </p>
        </div>

        <button
          onClick={handleEnablePush}
          disabled={pushStatus === "enabled" || pushStatus === "unsupported"}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
            pushStatus === "enabled"
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default"
              : "bg-brand-600 hover:bg-brand-700 text-white shadow-sm"
          }`}
        >
          <i className={`fi ${pushStatus === "enabled" ? "fi-sr-bell-ring" : "fi-rr-bell"} text-base`} />
          <span>
            {pushStatus === "enabled"
              ? "Đã bật Push thiết bị này"
              : pushStatus === "denied"
              ? "Trình duyệt đã chặn Push"
              : "Bật nhận Push Notification"}
          </span>
        </button>
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-2xl bg-brand-50 border border-brand-200 text-brand-800 text-xs sm:text-sm font-medium flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <i className="fi fi-sr-info text-brand-600" />
            {statusMsg}
          </span>
          <button onClick={() => setStatusMsg(null)} className="text-brand-600 hover:text-brand-800">
            <i className="fi fi-rr-cross-small text-lg" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Bắn thông báo */}
        <form
          onSubmit={handleSend}
          className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft space-y-4 h-fit"
        >
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <i className="fi fi-rr-paper-plane text-brand-600" />
            <span>Bắn thông báo mới</span>
          </h3>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Người nhận</label>
            <select
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="all">Tất cả người dùng ({usersList.length})</option>
              {usersList.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.displayName} ({u.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mức độ ưu tiên</label>
            <div className="grid grid-cols-3 gap-2">
              {(["normal", "important", "urgent"] as NotificationPriority[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`py-2 px-2 rounded-xl border text-xs font-semibold transition-all ${
                    priority === p
                      ? "border-brand-600 bg-brand-50 text-brand-700"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {PRIORITY_BADGE[p].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tiêu đề</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Nhắc nhở họp nhóm / Đóng tiền điện"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nội dung</label>
            <textarea
              required
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Nhập nội dung thông báo gửi tới người dùng..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={sending}
            className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <i className="fi fi-rr-paper-plane text-sm" />
            <span>{sending ? "Đang gửi..." : "Gửi thông báo ngay"}</span>
          </button>
        </form>

        {/* Danh sách thông báo đã nhận / đã gửi */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-soft">
          <h3 className="font-bold text-slate-900 text-base mb-4">
            Hộp thư thông báo ({notifications.length})
          </h3>

          {notifications.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <i className="fi fi-rr-bell-slash text-3xl mb-2 block" />
              <p className="text-sm">Chưa có thông báo nào.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => {
                const isRead = user ? n.readBy.includes(user.uid) : true;
                const badge = PRIORITY_BADGE[n.priority] || PRIORITY_BADGE.normal;
                return (
                  <div
                    key={n.id}
                    onClick={() => !isRead && onMarkRead(n.id)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                      isRead
                        ? "bg-white border-slate-100"
                        : "bg-brand-50/40 border-brand-200 shadow-xs"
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
                      <span className="text-xs text-slate-400">{formatTimeAgo(n.createdAt)}</span>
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
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
