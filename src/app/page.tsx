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
import AppLogo from "@/components/AppLogo";

export default function HomePage() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<AppTab>("dashboard");
  const {
    transactions,
    events,
    notifications,
    usersList,
    families,
    workLogs,
    unreadCount,
    pushStatus,
    toastMessage,
    showToast,
    dismissToast,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    sendNotification,
    markNotificationRead,
    deleteNotification,
    enableWebPush,
    disableWebPush,
    createManagedUser,
    updateManagedUser,
    deleteManagedUser,
    createFamily,
    updateFamily,
    deleteFamily,
    saveWorkLog,
  } = useAppData();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-pulse">
            <AppLogo size="lg" />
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
      onDeleteNotification={deleteNotification}
    >
      {/* Toast thông báo nổi */}
      {toastMessage && (
        <div
          className={`fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-50 rounded-2xl p-4 shadow-xl border flex items-start gap-3 ${
            toastMessage.variant === "error"
              ? "bg-rose-950 text-white border-rose-700"
              : toastMessage.variant === "success"
              ? "bg-emerald-950 text-white border-emerald-700"
              : "bg-slate-900 text-white border-slate-700"
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 ${
              toastMessage.variant === "error"
                ? "bg-rose-600"
                : toastMessage.variant === "success"
                ? "bg-emerald-600"
                : "bg-brand-500"
            }`}
          >
            <i
              className={`fi ${
                toastMessage.variant === "error"
                  ? "fi-rr-exclamation"
                  : toastMessage.variant === "success"
                  ? "fi-sr-check-circle"
                  : "fi-sr-bell-ring"
              } text-base`}
            />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm truncate">{toastMessage.title}</p>
            <p className="text-xs text-white/80 mt-0.5 line-clamp-3">{toastMessage.body}</p>
          </div>
          <button
            onClick={dismissToast}
            className="text-white/60 hover:text-white p-1"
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
          workLogs={workLogs}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === "calendar" && (
        <LunarCalendarView
          events={events}
          workLogs={workLogs}
          onAddEvent={addCalendarEvent}
          onUpdateEvent={updateCalendarEvent}
          onDeleteEvent={deleteCalendarEvent}
          onSaveWorkLog={saveWorkLog}
          onNotify={showToast}
        />
      )}

      {activeTab === "expenses" && (
        <ExpenseTrackerView
          transactions={transactions}
          onAddTransaction={addTransaction}
          onUpdateTransaction={updateTransaction}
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
          onDeleteNotification={deleteNotification}
          onNotify={showToast}
        />
      )}

      {activeTab === "settings" && (
        <SettingsView
          usersList={usersList}
          families={families}
          pushStatus={pushStatus}
          onEnablePush={enableWebPush}
          onDisablePush={disableWebPush}
          onCreateUser={createManagedUser}
          onUpdateUser={updateManagedUser}
          onDeleteUser={deleteManagedUser}
          onCreateFamily={createFamily}
          onUpdateFamily={updateFamily}
          onDeleteFamily={deleteFamily}
          onNotify={showToast}
        />
      )}
    </AppShell>
  );
}
