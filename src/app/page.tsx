"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/hooks/useAppData";
import AppShell, { AppTab } from "@/components/AppShell";
import AuthScreen from "@/components/AuthScreen";
import DashboardView from "@/components/DashboardView";
import LunarCalendarView from "@/components/LunarCalendarView";
import ExpenseTrackerView from "@/components/ExpenseTrackerView";
import NotificationsView from "@/components/NotificationsView";
import SettingsView from "@/components/SettingsView";

export default function HomePage() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<AppTab>("dashboard");
  const {
    transactions,
    events,
    notifications,
    usersList,
    unreadCount,
    pushStatus,
    toastMessage,
    dismissToast,
    addTransaction,
    deleteTransaction,
    addCalendarEvent,
    deleteCalendarEvent,
    sendNotification,
    markNotificationRead,
    enableWebPush,
    disableWebPush,
    createManagedUser,
    updateManagedUser,
    deleteManagedUser,
  } = useAppData();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center animate-pulse">
            <i className="fi fi-sr-sparkles text-2xl" />
          </div>
          <p className="text-sm font-medium text-slate-500">Đang tải iSimple...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <AppShell
      activeTab={activeTab}
      onTabChange={setActiveTab}
      unreadCount={unreadCount}
      notifications={notifications}
      pushStatus={pushStatus}
      onEnablePush={enableWebPush}
      onDisablePush={disableWebPush}
      onMarkRead={markNotificationRead}
    >
      {/* Toast thông báo nổi (Foreground FCM / In-app) */}
      {toastMessage && (
        <div className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-50 bg-slate-900 text-white rounded-2xl p-4 shadow-xl border border-slate-700 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-500 text-white flex items-center justify-center shrink-0">
            <i className="fi fi-sr-bell-ring text-base" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm truncate">{toastMessage.title}</p>
            <p className="text-xs text-slate-300 mt-0.5 line-clamp-2">{toastMessage.body}</p>
          </div>
          <button
            onClick={dismissToast}
            className="text-slate-400 hover:text-white p-1"
            aria-label="Đóng thông báo"
          >
            <i className="fi fi-rr-cross-small text-lg" />
          </button>
        </div>
      )}

      {activeTab === "dashboard" && (
        <DashboardView
          transactions={transactions}
          events={events}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === "calendar" && (
        <LunarCalendarView
          events={events}
          onAddEvent={addCalendarEvent}
          onDeleteEvent={deleteCalendarEvent}
        />
      )}

      {activeTab === "expenses" && (
        <ExpenseTrackerView
          transactions={transactions}
          onAddTransaction={addTransaction}
          onDeleteTransaction={deleteTransaction}
        />
      )}

      {activeTab === "notifications" && (
        <NotificationsView
          notifications={notifications}
          usersList={usersList}
          pushStatus={pushStatus}
          onEnablePush={enableWebPush}
          onDisablePush={disableWebPush}
          onSendNotification={sendNotification}
          onMarkRead={markNotificationRead}
        />
      )}

      {activeTab === "settings" && (
        <SettingsView
          usersList={usersList}
          pushStatus={pushStatus}
          onEnablePush={enableWebPush}
          onDisablePush={disableWebPush}
          onCreateUser={createManagedUser}
          onUpdateUser={updateManagedUser}
          onDeleteUser={deleteManagedUser}
        />
      )}
    </AppShell>
  );
}
