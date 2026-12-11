"use client";

import React, { useEffect, useState } from "react";
import { AppNotification, NotificationPriority } from "@/types";
import Modal from "@/components/Modal";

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
  const [cachedNotif, setCachedNotif] = useState(notification);

  useEffect(() => {
    if (notification) {
      setCachedNotif(notification);
    }
  }, [notification]);

  const activeNotif = notification || cachedNotif;
  const style = PRIORITY_STYLE[activeNotif?.priority || "normal"];

  return (
    <Modal
      open={Boolean(notification)}
      onClose={onClose}
      size="md"
      zIndex={100}
      dataConfirmModal
      customHeader={
        activeNotif && (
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
                {new Date(activeNotif.createdAt).toLocaleString("vi-VN")}
              </p>
            </div>
          </div>
        )
      }
      bodyClassName="space-y-4"
    >
      {activeNotif && (
        <>
          <div className="space-y-2.5">
            <h4 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
              {activeNotif.title}
            </h4>
            <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded-2xl p-3.5 border border-slate-200/70">
              {activeNotif.body}
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Người gửi: <strong className="text-slate-800">{activeNotif.senderName}</strong>
            </span>
            <span>
              Gửi tới:{" "}
              <strong className="text-slate-800">
                {activeNotif.targetUserId === "all"
                  ? "Tất cả"
                  : activeNotif.targetUserName || "Cá nhân"}
              </strong>
            </span>
          </div>
        </>
      )}
    </Modal>
  );
}
