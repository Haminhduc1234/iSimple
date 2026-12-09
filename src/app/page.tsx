"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/hooks/useAppData";
import AppShell, { AppTab } from "@/components/AppShell";
import AuthScreen from "@/components/AuthScreen";
import DashboardView from "@/components/DashboardView";
import AppLogo from "@/components/AppLogo";
import NotificationDetailModal from "@/components/NotificationDetailModal";
import { AppNotification } from "@/types";

const LunarCalendarView = dynamic(() => import("@/components/LunarCalendarView"), {
  ssr: false,
});
const ExpenseTrackerView = dynamic(() => import("@/components/ExpenseTrackerView"), {
  ssr: false,
});
const NotificationsView = dynamic(() => import("@/components/NotificationsView"), {
  ssr: false,
});
const SettingsView = dynamic(() => import("@/components/SettingsView"), {
  ssr: false,
});

export default function HomePage() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<AppTab>("dashboard");
  const [openedPushNotif, setOpenedPushNotif] = useState<Pick<
    AppNotification,
    "title" | "body" | "senderName" | "targetUserId" | "targetUserName" | "priority" | "createdAt"
  > | null>(null);

  // Mở popup chi tiết khi click vào thông báo đẩy từ PWA (qua URL query hoặc Service Worker postMessage)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const params = new URLSearchParams(window.location.search);
    const notifTitle = params.get("notifTitle");
    const notifBody = params.get("notifBody");
    if (notifTitle) {
      setOpenedPushNotif({
        title: notifTitle,
        body: notifBody || "",
        senderName: "Thông báo PWA",
        targetUserId: "all",
        priority: "normal",
        createdAt: Date.now(),
      });
      window.history.replaceState({}, "", window.location.pathname);
    }

    if ("serviceWorker" in navigator) {
      const handler = (event: MessageEvent) => {
        if (event.data?.type === "OPEN_NOTIFICATION") {
          setOpenedPushNotif({
            title: event.data.title || "Thông báo mới",
            body: event.data.body || "",
            senderName: "Thông báo PWA",
            targetUserId: "all",
            priority: "normal",
            createdAt: event.data.createdAt || Date.now(),
          });
        }
      };
      navigator.serviceWorker.addEventListener("message", handler);
      return () => navigator.serviceWorker.removeEventListener("message", handler);
    }
  }, []);
  const {
    transactions,
    events,
    notifications,
    usersList,
    families,
    workLogs,
    loadingStates,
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
      <div className="relative overflow-hidden min-h-[100dvh] flex items-center justify-center bg-slate-100 p-6">
        {/* Các khối ánh sáng chuyển động nhẹ ở nền */}
        <div className="pointer-events-none absolute -top-20 -left-20 w-72 h-72 rounded-full bg-brand-400/20 blur-3xl animate-pulse" />
        <div className="pointer-events-none absolute -bottom-24 -right-20 w-80 h-80 rounded-full bg-indigo-400/20 blur-3xl animate-pulse" />

        <div className="relative z-10 flex flex-col items-center gap-5">
          {/* Logo nổi bật kèm vòng hào quang xoay */}
          <div className="relative flex items-center justify-center">
            <div className="absolute -inset-3 rounded-3xl bg-gradient-to-tr from-brand-500/30 via-sky-400/20 to-indigo-500/30 blur-md animate-pulse" />
            <div className="relative w-20 h-20 rounded-3xl flex items-center justify-center">
              <span className="absolute inset-0 rounded-3xl border-2 border-transparent border-t-brand-600 border-r-indigo-500 animate-spin" />
              <AppLogo size="lg" />
            </div>
          </div>

          <div className="text-center space-y-1.5">
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900">iSimple</h1>
            <div className="flex items-center justify-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-600 animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-bounce" />
            </div>
          </div>

          {/* Thanh tiến trình shimmer mượt */}
          <div className="w-44 h-1.5 rounded-full bg-slate-200 overflow-hidden">
            <div className="w-2/5 h-full rounded-full bg-gradient-to-r from-brand-500 via-indigo-500 to-brand-600 animate-shimmer" />
          </div>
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
      loadingNotifs={loadingStates.notifications}
      pushStatus={pushStatus}
      onEnablePush={enableWebPush}
      onDisablePush={disableWebPush}
      onMarkRead={markNotificationRead}
      onDeleteNotification={deleteNotification}
    >
      {/* Toast thông báo nổi (click để xem chi tiết) */}
      {toastMessage && (
        <div
          onClick={() => {
            setOpenedPushNotif({
              title: toastMessage.title,
              body: toastMessage.body,
              senderName: "Hệ thống",
              targetUserId: "all",
              priority: toastMessage.variant === "error" ? "urgent" : "normal",
              createdAt: Date.now(),
            });
            dismissToast();
          }}
          className={`cursor-pointer fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-50 rounded-2xl p-4 shadow-xl border flex items-start gap-3 ${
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
            onClick={(e) => {
              e.stopPropagation();
              dismissToast();
            }}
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
          loadingTx={loadingStates.transactions}
          loadingEvents={loadingStates.events}
          loadingWorkLogs={loadingStates.workLogs}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === "calendar" && (
        <LunarCalendarView
          events={events}
          workLogs={workLogs}
          loadingEvents={loadingStates.events}
          loadingWorkLogs={loadingStates.workLogs}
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
          loadingTx={loadingStates.transactions}
          onAddTransaction={addTransaction}
          onUpdateTransaction={updateTransaction}
          onDeleteTransaction={deleteTransaction}
        />
      )}

      {activeTab === "notifications" && (
        <NotificationsView
          notifications={notifications}
          usersList={usersList}
          loadingNotifs={loadingStates.notifications}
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
          loadingUsers={loadingStates.users}
          loadingFamilies={loadingStates.families}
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
      <NotificationDetailModal
        notification={openedPushNotif}
        onClose={() => setOpenedPushNotif(null)}
      />
    </AppShell>
  );
}
