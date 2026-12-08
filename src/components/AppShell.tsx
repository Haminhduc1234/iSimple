"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { isFirebaseConfigured } from "@/lib/firebase";
import { formatTimeAgo } from "@/lib/format";
import { AppNotification } from "@/types";

export type AppTab = "dashboard" | "calendar" | "expenses" | "notifications" | "settings";

interface AppShellProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  unreadCount: number;
  notifications: AppNotification[];
  pushStatus: "idle" | "enabled" | "denied" | "unsupported";
  onEnablePush: () => Promise<{ ok: boolean; message: string }>;
  onDisablePush: () => Promise<{ ok: boolean; message: string }>;
  onMarkRead: (id: string) => Promise<void>;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: AppTab;
  label: string;
  icon: string;
  activeIcon: string;
  adminOnly?: boolean;
}[] = [
  { id: "dashboard", label: "Tổng quan", icon: "fi-rr-apps", activeIcon: "fi-sr-apps" },
  { id: "calendar", label: "Lịch Âm Dương", icon: "fi-rr-calendar", activeIcon: "fi-sr-calendar" },
  { id: "expenses", label: "Thu Chi", icon: "fi-rr-wallet", activeIcon: "fi-sr-wallet" },
  { id: "notifications", label: "Thông báo", icon: "fi-rr-bell", activeIcon: "fi-sr-bell", adminOnly: true },
  { id: "settings", label: "Cài đặt", icon: "fi-rr-settings", activeIcon: "fi-sr-settings", adminOnly: true },
];

export default function AppShell({
  activeTab,
  onTabChange,
  unreadCount,
  notifications,
  pushStatus,
  onEnablePush,
  onDisablePush,
  onMarkRead,
  children,
}: AppShellProps) {
  const { user, isDemoMode, signOut } = useAuth();
  const isAdminOrSuper = user?.role === "admin" || user?.role === "super_admin";

  const [showNotifBox, setShowNotifBox] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [togglingPush, setTogglingPush] = useState(false);

  const headerActionsRef = useRef<HTMLDivElement>(null);

  // Đóng popover thông báo & profile menu khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        headerActionsRef.current &&
        !headerActionsRef.current.contains(e.target as Node)
      ) {
        setShowNotifBox(false);
        setShowProfileMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowNotifBox(false);
        setShowProfileMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdminOrSuper);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="flex items-center gap-3 px-6 h-16 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-sm">
            <i className="fi fi-sr-sparkles text-lg" />
          </div>
          <h1 className="font-bold text-slate-900 text-lg leading-tight">iSimple</h1>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-1.5 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-3 rounded-2xl text-sm font-semibold transition-all ${
                  isActive
                    ? "bg-brand-50 text-brand-700 shadow-xs"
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
            className={`px-3 py-2.5 rounded-2xl text-xs flex items-center gap-2 ${
              isFirebaseConfigured && !isDemoMode
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-700"
            }`}
          >
            <i
              className={`fi ${
                isFirebaseConfigured && !isDemoMode ? "fi-sr-cloud-check" : "fi-rr-info"
              } text-sm`}
            />
            <span className="truncate font-semibold">
              {isFirebaseConfigured && !isDemoMode ? "Đã kết nối Firebase" : "Chế độ Demo"}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 lg:pl-72 flex flex-col min-h-screen pb-24 md:pb-0">
        {/* Top Bar (Desktop + Mobile): Chuông Thông Báo cạnh Avatar User */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 md:hidden">
            <div className="w-8 h-8 rounded-xl bg-brand-600 text-white flex items-center justify-center">
              <i className="fi fi-sr-sparkles text-base" />
            </div>
            <span className="font-bold text-slate-900 text-base">iSimple</span>
            {isDemoMode && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Demo
              </span>
            )}
          </div>

          <div className="hidden md:block text-sm font-semibold text-slate-600">
            {visibleNavItems.find((i) => i.id === activeTab)?.label || "Tổng quan"}
          </div>

          {/* Bell Icon + User Avatar + Popover Box */}
          <div ref={headerActionsRef} className="flex items-center gap-2.5 relative">
            <button
              onClick={() => {
                setShowNotifBox((prev) => !prev);
                setShowProfileMenu(false);
              }}
              className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                showNotifBox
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
                <div className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 font-bold text-sm flex items-center justify-center">
                  {user.displayName.charAt(0).toUpperCase()}
                </div>
                <span className="hidden sm:inline text-sm font-semibold text-slate-800 max-w-[120px] truncate">
                  {user.displayName}
                </span>
              </button>
            )}

            {/* Popover Box Thông báo ngay cạnh nút Chuông */}
            {showNotifBox && (
              <div className="absolute right-0 top-12 w-[calc(100vw-2rem)] sm:w-96 bg-white rounded-3xl shadow-xl border border-slate-200 z-50 overflow-hidden">
                <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/80">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">Thông báo</span>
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
                        pushStatus === "enabled" ? "text-emerald-700" : "text-slate-600"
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

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <div className="py-10 text-center text-slate-400 text-sm">
                      Chưa có thông báo nào.
                    </div>
                  ) : (
                    notifications.slice(0, 15).map((n) => {
                      const isRead = user ? n.readBy.includes(user.uid) : true;
                      return (
                        <div
                          key={n.id}
                          onClick={() => !isRead && onMarkRead(n.id)}
                          className={`p-3.5 cursor-pointer transition-colors ${
                            isRead ? "bg-white hover:bg-slate-50" : "bg-brand-50/50 hover:bg-brand-50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[11px] font-semibold text-brand-600 truncate flex items-center gap-1.5">
                              {!isRead && <span className="w-2 h-2 rounded-full bg-brand-600 shrink-0" />}
                              {n.senderName}
                            </span>
                            <span className="text-[11px] text-slate-400 shrink-0">
                              {formatTimeAgo(n.createdAt)}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-900 line-clamp-1">{n.title}</p>
                          <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{n.body}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Profile Popover */}
            {showProfileMenu && user && (
              <div className="absolute right-0 top-12 w-60 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 z-50">
                <p className="text-sm font-bold text-slate-900 truncate">{user.displayName}</p>
                <p className="text-xs text-slate-500 truncate mb-3">{user.email}</p>
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    signOut();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-lunar-600 hover:bg-lunar-50"
                >
                  <i className="fi fi-rr-sign-out-alt text-sm" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 py-2 flex items-center justify-around shadow-[0_-4px_20px_rgba(15,23,42,0.06)]">
        {visibleNavItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[52px] min-w-[60px] px-2.5 py-1.5 rounded-2xl transition-colors active:scale-95 ${
                isActive ? "bg-brand-50 text-brand-700" : "text-slate-500"
              }`}
            >
              <div className="relative">
                <i className={`fi ${isActive ? item.activeIcon : item.icon} text-xl`} />
                {item.id === "notifications" && unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-bold rounded-full bg-lunar-500 text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
