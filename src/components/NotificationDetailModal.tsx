"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AppNotification, NotificationPriority } from "@/types";

interface NotificationDetailModalProps {
  notification: Pick<
    AppNotification,
    "title" | "body" | "senderName" | "targetUserId" | "targetUserName" | "priority" | "createdAt"
  > | null;
  onClose: () => void;
}

const PRIORITY_STYLE: Record<
  NotificationPriority,
  { label: string; badge: string; iconBg: string }
> = {
  normal: {
    label: "Thông thường",
    badge: "bg-brand-50 text-brand-700",
    iconBg: "bg-brand-100 text-brand-600",
  },
  important: {
    label: "Quan trọng",
    badge: "bg-amber-100 text-amber-800",
    iconBg: "bg-amber-100 text-amber-700",
  },
  urgent: {
    label: "Khẩn cấp",
    badge: "bg-rose-100 text-rose-700",
    iconBg: "bg-rose-100 text-rose-600",
  },
};

export default function NotificationDetailModal({
  notification,
  onClose,
}: NotificationDetailModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!notification) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [notification, onClose]);

  if (!notification || !mounted) return null;

  const style = PRIORITY_STYLE[notification.priority || "normal"];

  return createPortal(
    <div
      data-confirm-modal="true"
      onClick={onClose}
      className="fixed inset-0 !mt-0 z-[100] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${style.iconBg}`}
            >
              <i className="fi fi-sr-bell-ring text-lg" />
            </div>
            <div className="min-w-0">
              <span
                className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${style.badge}`}
              >
                {style.label}
              </span>
              <p className="text-xs text-slate-400 mt-1">
                {new Date(notification.createdAt).toLocaleString("vi-VN")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0"
            aria-label="Đóng"
          >
            <i className="fi fi-rr-cross-small text-xl" />
          </button>
        </div>

        <div className="space-y-2.5">
          <h4 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
            {notification.title}
          </h4>
          <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded-2xl p-3.5 border border-slate-200/70">
            {notification.body}
          </p>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Người gửi: <strong className="text-slate-800">{notification.senderName}</strong>
          </span>
          <span>
            Gửi tới:{" "}
            <strong className="text-slate-800">
              {notification.targetUserId === "all"
                ? "Tất cả"
                : notification.targetUserName || "Cá nhân"}
            </strong>
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
