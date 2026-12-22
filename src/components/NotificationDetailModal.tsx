"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AppNotification, NotificationPriority, UserProfile } from "@/types";
import ColoredAmountText from "@/components/ColoredAmountText";
import Modal from "@/components/Modal";

interface NotificationDetailModalProps {
  notification: Pick<
    AppNotification,
    "title" | "body" | "senderName" | "targetUserId" | "targetUserName" | "priority" | "createdAt"
  > | null;
  onClose: () => void;
  showRecipients?: boolean;
  usersList?: UserProfile[];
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
  showRecipients = false,
  usersList = [],
}: NotificationDetailModalProps) {
  const [cachedNotif, setCachedNotif] = useState(notification);

  useEffect(() => {
    if (notification) {
      setCachedNotif(notification);
    }
  }, [notification]);

  const activeNotif = notification || cachedNotif;
  const style = PRIORITY_STYLE[activeNotif?.priority || "normal"];

  const recipientInfo = useMemo(() => {
    if (!activeNotif || !showRecipients) return null;
    const targetId = activeNotif.targetUserId;
    if (targetId === "all") {
      return {
        label: "Tất cả người dùng",
        icon: "fi-rr-users",
        members: usersList.map((u) => ({
          uid: u.uid,
          displayName: u.displayName || u.email || "Người dùng",
          email: u.email,
        })),
      };
    }
    if (targetId.startsWith("family:")) {
      const famId = targetId.slice("family:".length);
      const members = usersList
        .filter((u) => u.familyId === famId)
        .map((u) => ({
          uid: u.uid,
          displayName: u.displayName || u.email || "Người dùng",
          email: u.email,
        }));
      return {
        label: activeNotif.targetUserName
          ? `Gia đình: ${activeNotif.targetUserName}`
          : "Gia đình",
        icon: "fi-rr-home",
        members,
      };
    }
    const matched = usersList.find((u) => u.uid === targetId);
    return {
      label: matched?.displayName || activeNotif.targetUserName || "Người dùng",
      icon: "fi-rr-user",
      members: matched
        ? [
            {
              uid: matched.uid,
              displayName: matched.displayName || matched.email || "Người dùng",
              email: matched.email,
            },
          ]
        : [
            {
              uid: targetId,
              displayName: activeNotif.targetUserName || "Người dùng",
              email: "",
            },
          ],
    };
  }, [activeNotif, showRecipients, usersList]);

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
              className={`app-notif-bell w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${style.iconBg}`}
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
        <div className="space-y-3">
          <div className="space-y-2.5">
            <h4 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
              <ColoredAmountText text={activeNotif.title} />
            </h4>
            <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded-2xl p-3.5 border border-slate-200/70">
              {activeNotif.body}
            </p>
          </div>

          {showRecipients && recipientInfo && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                  <i className={`fi ${recipientInfo.icon} text-brand-600 text-xs`} />
                  <span>Đã gửi tới</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 font-semibold text-[11px] truncate max-w-[60%]">
                  {recipientInfo.label}
                  {recipientInfo.members.length > 1 ? ` (${recipientInfo.members.length})` : ""}
                </span>
              </div>

              {recipientInfo.members.length > 0 && (
                <div className="max-h-40 overflow-y-auto flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
                  {recipientInfo.members.map((m) => (
                    <span
                      key={m.uid}
                      title={m.email || m.displayName}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200/70 text-xs font-medium text-slate-700"
                    >
                      <span className="w-4 h-4 rounded-full bg-brand-100 text-brand-700 text-[9px] font-bold flex items-center justify-center shrink-0">
                        {m.displayName.charAt(0).toUpperCase()}
                      </span>
                      <span className="truncate max-w-[160px]">{m.displayName}</span>
                    </span>
                  ))}
                </div>
              )}

              {activeNotif.senderName && (
                <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-100">
                  Người gửi: <span className="font-medium text-slate-600">{activeNotif.senderName}</span>
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
