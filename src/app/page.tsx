"use client";

import React, { useCallback, useEffect, useState } from "react";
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
import NotificationDetailModal from "@/components/NotificationDetailModal";
import { AppNotification } from "@/types";

const TAB_ORDER: AppTab[] = [
  "dashboard",
  "calendar",
  "expenses",
  "notifications",
  "settings",
];

export default function HomePage() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<AppTab>("dashboard");
  const [screenAnimClass, setScreenAnimClass] = useState<string>("animate-screen");

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  }, [activeTab]);

  const handleTabChange = useCallback(
    (nextTab: AppTab) => {
      if (nextTab === activeTab) return;
      const prevIdx = TAB_ORDER.indexOf(activeTab);
      const nextIdx = TAB_ORDER.indexOf(nextTab);
      setScreenAnimClass(
        nextIdx > prevIdx ? "animate-screen-right" : "animate-screen-left"
      );
      setActiveTab(nextTab);
    },
    [activeTab]
  );
  const [openedPushNotif, setOpenedPushNotif] = useState<Pick<
    AppNotification,
    "title" | "body" | "senderName" | "targetUserId" | "targetUserName" | "priority" | "createdAt"
  > | null>(null);
  const [pendingTxTarget, setPendingTxTarget] = useState<{
    id: string;
    title: string;
    body: string;
    senderName?: string;
    priority?: AppNotification["priority"];
    createdAt: number;
  } | null>(null);
  const [openEventTarget, setOpenEventTarget] = useState<{
    id: string | null;
    date: string | null;
  } | null>(null);

  const handleOpenPushTarget = useCallback(
    (payload: {
      title: string;
      body: string;
      notifType?: string;
      refId?: string;
      eventDate?: string;
      senderName?: string;
      priority?: string;
      createdAt?: number;
    }) => {
      const priority: AppNotification["priority"] =
        payload.priority === "important" || payload.priority === "urgent"
          ? payload.priority
          : "normal";
      const createdAt = payload.createdAt || Date.now();

      if (payload.notifType === "transaction") {
        setActiveTab("expenses");
      } else if (payload.notifType === "calendar_event") {
        setActiveTab("calendar");
      } else if (user?.role === "admin" || user?.role === "super_admin") {
        setActiveTab("notifications");
      }

      setOpenedPushNotif({
        title: payload.title,
        body: payload.body,
        senderName: payload.senderName || "Thông báo PWA",
        targetUserId: "all",
        priority,
        createdAt,
      });
    },
    [user?.role]
  );

  // Mở popup chi tiết đúng loại khi click vào thông báo đẩy từ PWA (qua URL query hoặc Service Worker postMessage)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const params = new URLSearchParams(window.location.search);
    const notifTitle = params.get("notifTitle");
    const notifBody = params.get("notifBody");
    const notifType = params.get("notifType") || undefined;
    const refId = params.get("refId") || undefined;
    const eventDate = params.get("eventDate") || undefined;
    const notifSender = params.get("notifSender") || undefined;
    const notifPriority = params.get("notifPriority") || undefined;

    if (notifTitle || notifType) {
      handleOpenPushTarget({
        title: notifTitle || "Thông báo mới",
        body: notifBody || "",
        notifType,
        refId,
        eventDate,
        senderName: notifSender,
        priority: notifPriority,
        createdAt: Date.now(),
      });
      window.history.replaceState({}, "", window.location.pathname);
    }

    if ("serviceWorker" in navigator) {
      const handler = (event: MessageEvent) => {
        if (event.data?.type === "OPEN_NOTIFICATION") {
          handleOpenPushTarget({
            title: event.data.title || "Thông báo mới",
            body: event.data.body || "",
            notifType: event.data.notifType,
            refId: event.data.refId,
            eventDate: event.data.eventDate,
            senderName: event.data.senderName,
            priority: event.data.priority,
            createdAt: event.data.createdAt || Date.now(),
          });
        }
      };
      navigator.serviceWorker.addEventListener("message", handler);
      return () => navigator.serviceWorker.removeEventListener("message", handler);
    }
  }, [handleOpenPushTarget]);
  const {
    transactions,
    events,
    notifications,
    usersList,
    families,
    workLogs,
    savingsAccounts,
    moneyFunds,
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
    markAllNotificationsRead,
    deleteNotification,
    deleteAllNotifications,
    enableWebPush,
    disableWebPush,
    createManagedUser,
    updateManagedUser,
    deleteManagedUser,
    createFamily,
    updateFamily,
    deleteFamily,
    saveWorkLog,
    addSavingsAccount,
    updateSavingsAccount,
    deleteSavingsAccount,
    addMoneyFund,
    updateMoneyFund,
    deleteMoneyFund,
    reorderMoneyFunds,
  } = useAppData();

  // Fallback nếu giao dịch tham chiếu từ thông báo không còn tồn tại sau khi tải xong
  useEffect(() => {
    if (!pendingTxTarget || loadingStates.transactions) return;
    const exists = transactions.some((t) => t.id === pendingTxTarget.id);
    if (!exists) {
      setOpenedPushNotif({
        title: pendingTxTarget.title,
        body: pendingTxTarget.body,
        senderName: pendingTxTarget.senderName || "Thông báo PWA",
        targetUserId: "all",
        priority: pendingTxTarget.priority || "normal",
        createdAt: pendingTxTarget.createdAt,
      });
      setPendingTxTarget(null);
    }
  }, [pendingTxTarget, loadingStates.transactions, transactions]);

  if (loading) {
    return (
      <div className="app-loading-bg relative overflow-hidden min-h-[100dvh] flex items-center justify-center p-6">
        {/* Các khối ánh sáng & hình học cách điệu ở nền màn hình loading */}
        <div className="app-loading-orb-a pointer-events-none absolute -top-20 -left-20 w-72 h-72 rounded-full blur-3xl animate-pulse" />
        <div className="app-loading-orb-b pointer-events-none absolute -bottom-24 -right-20 w-80 h-80 rounded-full blur-3xl animate-pulse" />
        <div className="app-loading-orb-c pointer-events-none absolute top-1/4 -right-10 w-40 h-40 rounded-full" />
        <div className="app-loading-orb-d pointer-events-none absolute bottom-1/4 -left-10 w-36 h-36 rounded-full" />
        <div className="app-loading-ring-a pointer-events-none absolute top-16 left-10 sm:left-24 w-24 h-24 rounded-full border-2" />
        <div className="app-loading-ring-b pointer-events-none absolute bottom-20 right-10 sm:right-24 w-20 h-20 rounded-full border-2" />
        <div className="app-loading-sq-a pointer-events-none absolute top-28 right-8 sm:right-32 w-12 h-12 rounded-2xl rotate-12 border" />
        <div className="app-loading-sq-b pointer-events-none absolute bottom-28 left-8 sm:left-28 w-10 h-10 rounded-xl -rotate-12 border" />
        <div className="app-loading-dot-a pointer-events-none absolute top-1/2 left-16 w-3 h-3 rounded-full" />
        <div className="app-loading-dot-b pointer-events-none absolute top-20 left-1/2 w-2.5 h-2.5 rounded-full" />

        <div className="relative z-10 flex flex-col items-center gap-5">
          {/* Logo nổi bật kèm vòng hào quang xoay */}
          <div className="relative flex items-center justify-center">
            <div className="app-loading-halo absolute -inset-3 rounded-3xl blur-md animate-pulse" />
            <div className="relative w-20 h-20 rounded-3xl flex items-center justify-center">
              <span className="app-loading-spin absolute inset-0 rounded-3xl border-2 border-transparent animate-spin" />
              <AppLogo size="lg" />
            </div>
          </div>

          <div className="text-center space-y-1.5">
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900">iSimple</h1>
            <div className="flex items-center justify-center gap-1.5">
              <span className="app-loading-b1 w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:-0.3s]" />
              <span className="app-loading-b2 w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:-0.15s]" />
              <span className="app-loading-b3 w-1.5 h-1.5 rounded-full animate-bounce" />
            </div>
          </div>

          {/* Thanh tiến trình shimmer mượt */}
          <div className="w-44 h-1.5 rounded-full bg-slate-200 overflow-hidden">
            <div className="app-loading-bar w-2/5 h-full rounded-full animate-shimmer" />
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
      onTabChange={handleTabChange}
      unreadCount={unreadCount}
      notifications={notifications}
      loadingNotifs={loadingStates.notifications}
      pushStatus={pushStatus}
      onEnablePush={enableWebPush}
      onDisablePush={disableWebPush}
      onMarkRead={markNotificationRead}
      onMarkAllRead={markAllNotificationsRead}
      onDeleteNotification={deleteNotification}
      onDeleteAllNotifications={deleteAllNotifications}
    >
      {/* Toast thông báo nổi (click để xem chi tiết) */}
      {toastMessage && (
        <div
          onClick={() => {
            handleOpenPushTarget({
              title: toastMessage.title,
              body: toastMessage.body,
              notifType: toastMessage.notifType,
              refId: toastMessage.refId,
              eventDate: toastMessage.eventDate,
              senderName: toastMessage.senderName || "Hệ thống",
              priority:
                toastMessage.priority ||
                (toastMessage.variant === "error" ? "urgent" : "normal"),
              createdAt: Date.now(),
            });
            dismissToast();
          }}
          className={`cursor-pointer fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-50 rounded-2xl p-4 shadow-xl border flex items-start gap-3 ${
            toastMessage.variant === "error"
              ? "bg-rose-950 text-white border-rose-700"
              : toastMessage.variant === "success"
              ? "app-toast bg-emerald-950 text-white border-emerald-700"
              : "app-toast bg-slate-900 text-white border-slate-700"
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 ${
              toastMessage.variant === "error"
                ? "bg-rose-600"
                : toastMessage.variant === "success"
                ? "app-toast-icon bg-emerald-600"
                : "app-toast-icon bg-brand-500"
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

      <div key={activeTab} className={screenAnimClass}>
      {activeTab === "dashboard" && (
        <DashboardView
          transactions={transactions}
          events={events}
          workLogs={workLogs}
          savingsAccounts={savingsAccounts}
          loadingTx={loadingStates.transactions}
          loadingEvents={loadingStates.events}
          loadingWorkLogs={loadingStates.workLogs}
          loadingSavings={loadingStates.savings}
          onNavigate={handleTabChange}
        />
      )}

      {activeTab === "calendar" && (
        <LunarCalendarView
          events={events}
          workLogs={workLogs}
          loadingEvents={loadingStates.events}
          loadingWorkLogs={loadingStates.workLogs}
          openEventId={openEventTarget?.id}
          openEventDate={openEventTarget?.date}
          onClearOpenEvent={() => setOpenEventTarget(null)}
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
          moneyFunds={moneyFunds}
          loadingTx={loadingStates.transactions}
          loadingFunds={loadingStates.funds}
          openTransactionId={pendingTxTarget?.id}
          onClearOpenTransactionId={() => setPendingTxTarget(null)}
          onAddTransaction={addTransaction}
          onUpdateTransaction={updateTransaction}
          onDeleteTransaction={deleteTransaction}
          onAddFund={addMoneyFund}
          onUpdateFund={updateMoneyFund}
          onDeleteFund={deleteMoneyFund}
          onReorderFunds={reorderMoneyFunds}
          onNotify={showToast}
        />
      )}

      {activeTab === "notifications" && (
        <NotificationsView
          notifications={notifications}
          usersList={usersList}
          loadingNotifs={loadingStates.notifications}
          onSendNotification={sendNotification}
          onMarkRead={markNotificationRead}
          onMarkAllRead={markAllNotificationsRead}
          onDeleteNotification={deleteNotification}
          onDeleteAllNotifications={deleteAllNotifications}
          onNotify={showToast}
        />
      )}

      {activeTab === "settings" && (
        <SettingsView
          usersList={usersList}
          families={families}
          savingsAccounts={savingsAccounts}
          loadingUsers={loadingStates.users}
          loadingFamilies={loadingStates.families}
          loadingSavings={loadingStates.savings}
          onCreateUser={createManagedUser}
          onUpdateUser={updateManagedUser}
          onDeleteUser={deleteManagedUser}
          onCreateFamily={createFamily}
          onUpdateFamily={updateFamily}
          onDeleteFamily={deleteFamily}
          onAddSavingsAccount={addSavingsAccount}
          onUpdateSavingsAccount={updateSavingsAccount}
          onDeleteSavingsAccount={deleteSavingsAccount}
          onNotify={showToast}
        />
      )}
      </div>
      <NotificationDetailModal
        notification={openedPushNotif}
        onClose={() => setOpenedPushNotif(null)}
      />
    </AppShell>
  );
}
