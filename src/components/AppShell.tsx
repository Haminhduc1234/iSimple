"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { isFirebaseConfigured } from "@/lib/firebase";
import { formatTimeAgo } from "@/lib/format";
import { AppNotification } from "@/types";
import AppLogo from "@/components/AppLogo";
import ColoredAmountText from "@/components/ColoredAmountText";
import ConfirmModal from "@/components/ConfirmModal";
import LoadingState from "@/components/LoadingState";
import NotificationDetailModal from "@/components/NotificationDetailModal";
import SwipeableRow from "@/components/SwipeableRow";

export type AppTab = "dashboard" | "calendar" | "expenses" | "notifications" | "settings";

interface AppShellProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  unreadCount: number;
  notifications: AppNotification[];
  loadingNotifs?: boolean;
  pushStatus: "idle" | "enabled" | "denied" | "unsupported";
  onEnablePush: () => Promise<{ ok: boolean; message: string }>;
  onDisablePush: () => Promise<{ ok: boolean; message: string }>;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDeleteNotification: (id: string) => Promise<void>;
  onDeleteAllNotifications: () => Promise<void>;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: AppTab;
  label: string;
  mobileLabel?: string;
  icon: string;
  activeIcon: string;
  adminOnly?: boolean;
}[] = [
    { id: "dashboard", label: "Tổng quan", icon: "fi-rr-apps", activeIcon: "fi-sr-apps" },
    { id: "calendar", label: "Lịch Âm Dương", mobileLabel: "Lịch", icon: "fi-rr-calendar", activeIcon: "fi-sr-calendar" },
    { id: "expenses", label: "Thu Chi", icon: "fi-rr-wallet", activeIcon: "fi-sr-wallet" },
    { id: "notifications", label: "Thông báo", icon: "fi-rr-bell", activeIcon: "fi-sr-bell", adminOnly: true },
    { id: "settings", label: "Cài đặt", icon: "fi-rr-settings", activeIcon: "fi-sr-settings", adminOnly: true },
  ];

export default function AppShell({
  activeTab,
  onTabChange,
  unreadCount,
  notifications,
  loadingNotifs = false,
  pushStatus,
  onEnablePush,
  onDisablePush,
  onMarkRead,
  onMarkAllRead,
  onDeleteNotification,
  onDeleteAllNotifications,
  children,
}: AppShellProps) {
  const { user, signOut } = useAuth();
  const { theme, hasThemeUpdate, applyThemeUpdate } = useTheme();
  const centerBtnStyle =
    theme === "christmas"
      ? {
          active:
            "bg-gradient-to-tr from-emerald-700 via-emerald-600 to-red-600 shadow-[0_12px_28px_rgba(21,128,61,0.5)] scale-105",
          idle:
            "bg-gradient-to-tr from-emerald-600 via-emerald-600 to-red-500 shadow-[0_10px_24px_rgba(21,128,61,0.4)]",
        }
      : theme === "tet"
        ? {
            active:
              "bg-gradient-to-tr from-red-700 via-red-600 to-amber-500 shadow-[0_12px_28px_rgba(185,28,28,0.5)] scale-105",
            idle:
              "bg-gradient-to-tr from-red-600 via-red-600 to-amber-500 shadow-[0_10px_24px_rgba(185,28,28,0.4)]",
          }
        : {
            active:
              "bg-gradient-to-tr from-brand-700 via-brand-600 to-indigo-600 shadow-[0_12px_28px_rgba(37,99,235,0.55)] scale-105",
            idle:
              "bg-gradient-to-tr from-brand-600 via-brand-600 to-indigo-600 shadow-[0_10px_24px_rgba(37,99,235,0.45)]",
          };
  const bottomBarBg = "bg-white/30";
  const sidebarActiveClass =
    theme === "christmas"
      ? "text-emerald-700 font-bold"
      : theme === "tet"
        ? "text-red-700 font-bold"
        : "text-brand-700 font-bold";
  const mobileActiveClass =
    theme === "christmas"
      ? "text-emerald-700"
      : theme === "tet"
        ? "text-red-700"
        : "text-brand-700";
  const isAdminOrSuper = user?.role === "admin" || user?.role === "super_admin";

  const [showNotifBox, setShowNotifBox] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [togglingPush, setTogglingPush] = useState(false);
  const [confirmDeleteNotif, setConfirmDeleteNotif] = useState<AppNotification | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [processingBulk, setProcessingBulk] = useState(false);
  const [visibleNotifCount, setVisibleNotifCount] = useState(15);
  const [detailNotif, setDetailNotif] = useState<AppNotification | null>(null);
  const [openSwipedNotifId, setOpenSwipedNotifId] = useState<string | null>(null);

  const headerActionsRef = useRef<HTMLDivElement>(null);

  // Đóng popover thông báo & profile menu khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-confirm-modal="true"]')) {
        return;
      }
      if (
        headerActionsRef.current &&
        !headerActionsRef.current.contains(target as Node)
      ) {
        setShowNotifBox(false);
        setShowProfileMenu(false);
        setOpenSwipedNotifId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowNotifBox(false);
        setShowProfileMenu(false);
        setOpenSwipedNotifId(null);
      }
    };
    document.addEventListener("click", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("click", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdminOrSuper);

  // Sắp xếp để "Thu Chi" luôn nằm chính giữa thanh menu mobile (dù có 3 hay 5 mục)
  const mobileNavItems = isAdminOrSuper
    ? visibleNavItems
    : [
      visibleNavItems.find((i) => i.id === "dashboard")!,
      visibleNavItems.find((i) => i.id === "expenses")!,
      visibleNavItems.find((i) => i.id === "calendar")!,
    ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="flex items-center gap-3 px-6 h-16 border-b border-slate-100">
          <AppLogo size="md" />
          <h1 className="font-bold text-slate-900 text-lg leading-tight">iSimple</h1>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-1.5 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-3 rounded-2xl text-sm font-semibold transition-all ${isActive
                  ? sidebarActiveClass
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
              >
                <span className="flex items-center gap-3">
                  <i className={`fi ${isActive ? item.activeIcon : item.icon} text-lg`} />
                  <span>{item.label}</span>
                </span>
                {item.id === "notifications" && unreadCount > 0 && (
                  <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-lunar-500 text-white">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Trạng thái Firebase ở đáy Sidebar */}
        <div className="p-4 border-t border-slate-100">
          <div
            className={`px-3 py-2.5 rounded-2xl text-xs flex items-center gap-2 ${isFirebaseConfigured
              ? "bg-emerald-50 text-emerald-700"
              : "bg-amber-50 text-amber-700"
              }`}
          >
            <i
              className={`fi ${isFirebaseConfigured ? "fi-sr-cloud-check" : "fi-rr-info"
                } text-sm`}
            />
            <span className="truncate font-semibold">
              {isFirebaseConfigured ? "Đã kết nối Firebase" : "Chưa kết nối Firebase"}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 lg:pl-72 flex flex-col min-h-screen pb-20 md:pb-0">
        {/* Top Bar (Desktop + Mobile): Chuông Thông Báo cạnh Avatar User */}
        <header
          className={`sticky top-0 ${showNotifBox || showProfileMenu ? "z-50" : "z-20"
            } bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between`}
        >
          <div className="flex items-center gap-2.5 md:hidden">
            <AppLogo size="sm" />
            <span className="font-bold text-slate-900 text-base">iSimple</span>
          </div>

          <div className="hidden md:block text-sm font-semibold text-slate-600">
            {visibleNavItems.find((i) => i.id === activeTab)?.label || "Tổng quan"}
          </div>

          {/* Nút cập nhật giao diện/icon + Bell Icon + User Avatar + Popover Box */}
          <div ref={headerActionsRef} className="flex items-center gap-2 relative">
            {hasThemeUpdate && (
              <button
                type="button"
                onClick={() => void applyThemeUpdate()}
                className="h-8 px-2.5 sm:px-3 rounded-full app-theme-btn text-white text-[11px] sm:text-xs font-bold flex items-center gap-1.5 shadow-sm hover:opacity-95 active:scale-95 transition-all whitespace-nowrap"
                title="Có giao diện/icon mới, bấm để cập nhật"
              >
                <i className="fi fi-rr-refresh text-xs leading-none" />
                <span>Cập nhật</span>
              </button>
            )}
            <button
              onClick={() => {
                setShowNotifBox((prev) => {
                  if (prev) {
                    setVisibleNotifCount(15);
                  } else {
                    console.log("[Notifications] Danh sách thông báo:", notifications);
                  }
                  return !prev;
                });
                setShowProfileMenu(false);
              }}
              className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-colors ${showNotifBox
                ? "bg-brand-50 text-brand-700"
                : "text-slate-600 hover:bg-slate-100"
                }`}
              aria-label="Mở hộp thông báo"
            >
              <i className={`fi ${showNotifBox ? "fi-sr-bell" : "fi-rr-bell"} text-lg`} />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-bold rounded-full bg-lunar-500 text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            {user && (
              <button
                onClick={() => {
                  setShowProfileMenu((prev) => !prev);
                  setShowNotifBox(false);
                }}
                className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full hover:bg-slate-100 transition-colors"
                aria-label="Tài khoản"
              >
                <div className="w-9 h-9 rounded-full app-theme-avatar font-bold text-sm flex items-center justify-center shadow-xs">
                  {user.displayName.charAt(0).toUpperCase()}
                </div>
                <span className="hidden sm:inline text-sm font-semibold text-slate-800 max-w-[120px] truncate">
                  {user.displayName}
                </span>
              </button>
            )}

            {/* Popover Box Thông báo ngay cạnh nút Chuông */}
            {showNotifBox && (
              <div className="animate-popover absolute right-0 top-12 w-[calc(100vw-2rem)] sm:w-[400px] bg-slate-100/95 backdrop-blur-xl rounded-3xl shadow-[0_20px_50px_-12px_rgba(15,23,42,0.28)] border border-slate-200/90 ring-1 ring-slate-900/5 z-50 overflow-hidden">
                <div className="app-modal-header px-4 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-2 bg-white">
                  <div className="flex items-center gap-2">
                    <div className="app-notif-bell w-7 h-7 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
                      <i className="fi fi-sr-bell text-sm" />
                    </div>
                    <span className="app-modal-title font-bold text-slate-900 text-sm">Thông báo</span>
                    {unreadCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-lunar-100 text-lunar-700 text-[11px] font-bold">
                        {unreadCount} mới
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={togglingPush}
                    onClick={async () => {
                      setTogglingPush(true);
                      try {
                        if (pushStatus === "enabled") {
                          await onDisablePush();
                        } else {
                          await onEnablePush();
                        }
                      } finally {
                        setTogglingPush(false);
                      }
                    }}
                    className="flex items-center gap-2 text-xs font-semibold disabled:opacity-60"
                    title="Bật / Tắt nhận thông báo"
                  >
                    <span
                      className={
                        pushStatus === "enabled"
                          ? "app-push-status-on text-brand-700"
                          : "app-push-status-off text-slate-600"
                      }
                    >
                      {togglingPush
                        ? "Đang xử lý..."
                        : pushStatus === "enabled"
                          ? "Đang bật"
                          : pushStatus === "denied"
                            ? "Bị chặn"
                            : pushStatus === "unsupported"
                              ? "Cần HTTPS"
                              : "Đang tắt"}
                    </span>
                    <span
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${pushStatus === "enabled" ? "app-theme-btn" : "bg-slate-300"
                        }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${pushStatus === "enabled" ? "translate-x-6" : "translate-x-1"
                          }`}
                      />
                    </span>
                  </button>
                </div>

                {notifications.length > 0 && (
                  <div className="px-4 py-2 border-b border-slate-200/80 bg-slate-50/90 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      {notifications.length} thông báo
                    </span>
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
                        className="p-1.5 rounded-lg text-brand-600 hover:text-brand-700 text-xs font-semibold flex items-center justify-center disabled:opacity-40 transition-colors"
                        title="Đánh dấu đã đọc tất cả"
                        aria-label="Đánh dấu đã đọc tất cả"
                      >
                        <i className="fi fi-rr-check-double text-xs" />
                      </button>
                      <button
                        type="button"
                        disabled={processingBulk}
                        onClick={() => setConfirmDeleteAll(true)}
                        className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 text-xs font-semibold flex items-center justify-center disabled:opacity-40 transition-colors"
                        title="Xóa tất cả thông báo"
                        aria-label="Xóa tất cả thông báo"
                      >
                        <i className="fi fi-rr-trash text-xs" />
                      </button>
                    </div>
                  </div>
                )}

                <div
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    if (
                      visibleNotifCount < notifications.length &&
                      el.scrollTop + el.clientHeight >= el.scrollHeight - 48
                    ) {
                      setVisibleNotifCount((prev) =>
                        Math.min(notifications.length, prev + 15)
                      );
                    }
                  }}
                  className="max-h-96 overflow-y-auto p-2.5"
                >
                  {loadingNotifs ? (
                    <div className="bg-white rounded-2xl border border-slate-200/70">
                      <LoadingState compact label="Đang tải thông báo..." />
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="py-10 px-4 flex flex-col items-center justify-center gap-3 text-center text-slate-400 text-sm bg-white rounded-2xl border border-slate-200/70">
                      <i className="fi fi-rr-bell-slash text-2xl leading-none text-slate-300" />
                      <p>Chưa có thông báo nào.</p>
                    </div>
                  ) : (
                    <>
                      <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-200/80 overflow-hidden">
                        {notifications.slice(0, visibleNotifCount).map((n) => {
                          const isRead = user ? n.readBy.includes(user.uid) : true;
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
                                const willBeEmpty =
                                  notifications.filter((item) => item.id !== n.id).length === 0;
                                await onDeleteNotification(n.id);
                                setOpenSwipedNotifId((prev) => (prev === n.id ? null : prev));
                                if (willBeEmpty) {
                                  setShowNotifBox(false);
                                }
                              }}
                              deleteAriaLabel="Xóa thông báo ngay"
                              contentClassName={`px-3 py-2 cursor-pointer transition-colors flex  gap-2.5 ${isRead
                                ? "bg-white hover:bg-slate-50"
                                : "bg-brand-50/40 hover:bg-brand-50/70"
                                }`}
                            >
                              <div
                                className={`app-notif-bell w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${iconColors}`}
                              >
                                <i className="fi fi-sr-bell-ring text-xs" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                                    {!isRead && <span className="w-1.5 h-1.5 rounded-full bg-brand-600 shrink-0" />}
                                    <span className="truncate">
                                      <ColoredAmountText text={n.title} />
                                    </span>
                                  </p>
                                  <span className="text-[10px] text-slate-400 shrink-0">
                                    {formatTimeAgo(n.createdAt)}
                                  </span>
                                </div>
                                {n.body && (
                                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                    {n.body}
                                  </p>
                                )}
                              </div>
                            </SwipeableRow>
                          );
                        })}
                      </div>
                      {visibleNotifCount < notifications.length && (
                        <p className="text-center text-[11px] text-slate-400 py-2">
                          Cuộn xuống để xem thêm ({visibleNotifCount}/{notifications.length})
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Profile Popover */}
            {showProfileMenu && user && (
              <div className="absolute right-0 top-12 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 z-50">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{user.displayName}</p>
                  {user.familyName && (
                    <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[10px] font-semibold max-w-[115px]">
                      <i className="fi fi-rr-home text-[9px] shrink-0" />
                      <span className="truncate">{user.familyName}</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 truncate mt-0.5">{user.email}</p>
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    signOut();
                  }}
                  className="mt-3 w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-lunar-600 hover:bg-lunar-50"
                >
                  <i className="fi fi-rr-sign-out-alt text-sm" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-2.5 sm:px-6 lg:px-8 py-3 sm:py-7 overflow-x-clip">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation - Hiệu ứng Liquid Glass, Thu Chi nổi bật chính giữa */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 px-2.5 pb-2 pt-1 pointer-events-none">
        <div
          className={`relative pointer-events-auto mx-auto max-w-md h-[68px] rounded-[30px] ${bottomBarBg} backdrop-blur-3xl backdrop-saturate-150 shadow-[0_14px_38px_-6px_rgba(15,23,42,0.18)] px-2 grid ${isAdminOrSuper ? "grid-cols-5" : "grid-cols-3"
            } items-center`}
        >
          {/* Lớp ánh sáng phản chiếu bề mặt kính lỏng */}
          <div className="pointer-events-none absolute inset-0 rounded-[30px] bg-gradient-to-b from-white/35 via-white/5 to-transparent" />

          {mobileNavItems.map((item) => {
            const isActive = activeTab === item.id;
            const isCenterExpenses = item.id === "expenses";

            if (isCenterExpenses) {
              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  aria-label={item.mobileLabel || item.label}
                  title={item.mobileLabel || item.label}
                  className="relative z-10 flex items-center justify-center -mt-4 active:scale-95 transition-transform"
                >
                  <div
                    className={`w-[56px] h-[56px] rounded-full flex items-center justify-center text-white transition-all ${isActive
                      ? centerBtnStyle.active
                      : centerBtnStyle.idle
                      }`}
                  >
                    <i className={`fi ${isActive ? item.activeIcon : item.icon} text-[22px]`} />
                  </div>
                </button>
              );
            }

            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                aria-label={item.mobileLabel || item.label}
                title={item.mobileLabel || item.label}
                className={`relative z-10 flex items-center justify-center py-2 px-1 rounded-2xl transition-all active:scale-95 ${isActive
                  ? mobileActiveClass
                  : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                <div className="relative flex items-center justify-center">
                  <i className={`fi ${isActive ? item.activeIcon : item.icon} text-xl`} />
                  {item.id === "notifications" && unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 flex items-center justify-center text-[9px] font-bold rounded-full bg-lunar-500 text-white shadow-xs">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Backdrop làm mờ nền app khi mở hộp thông báo */}
      {showNotifBox &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onClick={(e) => {
              e.stopPropagation();
              setShowNotifBox(false);
              setOpenSwipedNotifId(null);
            }}
            className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-sm"
            aria-hidden="true"
          />,
          document.body
        )}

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
            const willBeEmpty =
              notifications.filter((n) => n.id !== confirmDeleteNotif.id).length === 0;
            await onDeleteNotification(confirmDeleteNotif.id);
            setConfirmDeleteNotif(null);
            if (willBeEmpty) {
              setShowNotifBox(false);
            }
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
            setShowNotifBox(false);
          } finally {
            setProcessingBulk(false);
          }
        }}
      />
    </div>
  );
}
