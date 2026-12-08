"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { isFirebaseConfigured } from "@/lib/firebase";

export type AppTab = "dashboard" | "calendar" | "expenses" | "notifications";

interface AppShellProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  unreadCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: string; activeIcon: string }[] = [
  { id: "dashboard", label: "Tổng quan", icon: "fi-rr-apps", activeIcon: "fi-sr-apps" },
  { id: "calendar", label: "Lịch Âm Dương", icon: "fi-rr-calendar", activeIcon: "fi-sr-calendar" },
  { id: "expenses", label: "Thu Chi", icon: "fi-rr-wallet", activeIcon: "fi-sr-wallet" },
  { id: "notifications", label: "Thông báo", icon: "fi-rr-bell", activeIcon: "fi-sr-bell" },
];

export default function AppShell({
  activeTab,
  onTabChange,
  unreadCount,
  children,
}: AppShellProps) {
  const { user, isDemoMode, signOut } = useAuth();
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200/80 z-30">
        <div className="flex items-center gap-3 px-6 h-16 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-sm">
            <i className="fi fi-sr-sparkles text-lg" />
          </div>
          <div>
            <h1 className="font-bold text-slate-900 text-lg leading-tight">iSimple</h1>
            <p className="text-[11px] text-slate-500 font-medium">Lịch & Thu Chi thông minh</p>
          </div>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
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
                  <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-lunar-500 text-white">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Trạng thái Firebase & User Profile ở đáy Sidebar */}
        <div className="p-4 border-t border-slate-100 space-y-3">
          <div
            className={`px-3 py-2 rounded-xl text-xs flex items-center gap-2 ${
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
            <span className="truncate font-medium">
              {isFirebaseConfigured && !isDemoMode
                ? "Đã kết nối Firebase"
                : "Chế độ Demo (Local)"}
            </span>
          </div>

          {user && (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-semibold text-sm shrink-0">
                  {user.displayName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 truncate">
                    {user.displayName}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
              </div>
              <button
                onClick={signOut}
                title="Đăng xuất"
                className="p-2 rounded-lg text-slate-400 hover:text-lunar-600 hover:bg-lunar-50 transition-colors"
              >
                <i className="fi fi-rr-sign-out-alt text-base" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 lg:pl-72 flex flex-col min-h-screen pb-20 md:pb-0">
        {/* Mobile Top Header */}
        <header className="md:hidden sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand-600 text-white flex items-center justify-center">
              <i className="fi fi-sr-sparkles text-base" />
            </div>
            <span className="font-bold text-slate-900 text-base">iSimple</span>
            {isDemoMode && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Demo
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 relative">
            <button
              onClick={() => onTabChange("notifications")}
              className="relative p-2 rounded-full text-slate-600 hover:bg-slate-100"
              aria-label="Thông báo"
            >
              <i className="fi fi-rr-bell text-lg" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-lunar-500" />
              )}
            </button>

            {user && (
              <button
                onClick={() => setShowProfileMenu((prev) => !prev)}
                className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 font-semibold text-sm flex items-center justify-center"
              >
                {user.displayName.charAt(0).toUpperCase()}
              </button>
            )}

            {showProfileMenu && user && (
              <div className="absolute right-0 top-12 w-56 bg-white rounded-2xl shadow-lg border border-slate-200 p-3 z-40">
                <p className="text-sm font-semibold text-slate-900 truncate">{user.displayName}</p>
                <p className="text-xs text-slate-500 truncate mb-3">{user.email}</p>
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    signOut();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-lunar-600 hover:bg-lunar-50"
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
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 py-1.5 flex items-center justify-around">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1 px-3 rounded-xl transition-colors ${
                isActive ? "text-brand-600" : "text-slate-500"
              }`}
            >
              <div className="relative">
                <i className={`fi ${isActive ? item.activeIcon : item.icon} text-xl`} />
                {item.id === "notifications" && unreadCount > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 flex items-center justify-center text-[10px] font-bold rounded-full bg-lunar-500 text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
