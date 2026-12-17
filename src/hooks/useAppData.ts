"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { deleteToken, getToken, onMessage } from "firebase/messaging";
import { db, getFirebaseMessaging, isFirebaseConfigured } from "@/lib/firebase";
import { formatVND, toISODateString } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";
import {
  AppNotification,
  CalendarEvent,
  Family,
  FundHistoryAction,
  FundHistoryItem,
  MoneyFund,
  NotificationPriority,
  SavingsAccount,
  Transaction,
  UserProfile,
  UserRole,
  WorkLog,
} from "@/types";

const LS_TX = "isimple_demo_transactions";
const LS_EVENTS = "isimple_demo_events";
const LS_NOTIFS = "isimple_demo_notifications";
const LS_WORKLOGS = "isimple_demo_worklogs";
const LS_SAVINGS = "isimple_demo_savings";
const LS_FUNDS = "isimple_demo_funds";

function getInitialDemoTransactions(uid: string): Transaction[] {
  const today = toISODateString(new Date());
  return [
    {
      id: "tx-1",
      userId: uid,
      type: "income",
      amount: 15000000,
      category: "Lương",
      note: "Lương tháng này",
      date: today,
      createdAt: Date.now() - 86400000 * 2,
    },
    {
      id: "tx-2",
      userId: uid,
      type: "expense",
      amount: 65000,
      category: "Ăn uống",
      note: "Cơm trưa & cà phê",
      date: today,
      createdAt: Date.now() - 3600000 * 5,
    },
    {
      id: "tx-3",
      userId: uid,
      type: "expense",
      amount: 320000,
      category: "Mua sắm",
      note: "Đồ dùng gia đình",
      date: today,
      createdAt: Date.now() - 3600000 * 2,
    },
  ];
}

function getInitialDemoNotifications(uid: string): AppNotification[] {
  return [
    {
      id: "notif-1",
      title: "Chào mừng đến với iSimple!",
      body: "Bạn có thể xem lịch âm dương, ghi chép thu chi hàng ngày và bắn thông báo tới các thành viên.",
      senderId: "system",
      senderName: "Hệ thống iSimple",
      targetUserId: "all",
      targetUserName: "Tất cả người dùng",
      priority: "important",
      readBy: [],
      createdAt: Date.now() - 1800000,
      pushSent: false,
    },
    {
      id: "notif-2",
      title: "Nhắc nhở ghi chép thu chi",
      body: "Đừng quên cập nhật các khoản chi tiêu hôm nay để theo dõi ngân sách hiệu quả nhé.",
      senderId: uid,
      senderName: "Trợ lý tài chính",
      targetUserId: uid,
      priority: "normal",
      readBy: [],
      createdAt: Date.now() - 600000,
      pushSent: false,
    },
  ];
}

export function useAppData() {
  const { user, isDemoMode, getIdToken } = useAuth();
  const userUid = user?.uid;
  const userFamilyId = user?.familyId;
  const userRole = user?.role;
  const userRef = useRef(user);
  userRef.current = user;
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [families, setFamilies] = useState<Family[]>([]);
  const [workLogs, setWorkLogs] = useState<WorkLog[]>([]);
  const [savingsAccounts, setSavingsAccounts] = useState<SavingsAccount[]>([]);
  const [moneyFunds, setMoneyFunds] = useState<MoneyFund[]>([]);
  const [loadingStates, setLoadingStates] = useState({
    transactions: true,
    events: true,
    workLogs: true,
    notifications: true,
    users: true,
    families: true,
    savings: true,
    funds: true,
  });
  const [pushStatus, setPushStatus] = useState<"idle" | "enabled" | "denied" | "unsupported">("idle");
  const [currentFcmToken, setCurrentFcmToken] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{
    title: string;
    body: string;
    variant?: "info" | "success" | "error";
    notifType?: "transaction" | "calendar_event" | "notification";
    refId?: string;
    eventDate?: string;
    senderName?: string;
    priority?: NotificationPriority;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerToast = useCallback(
    (
      nextToast: {
        title: string;
        body: string;
        variant?: "info" | "success" | "error";
        notifType?: "transaction" | "calendar_event" | "notification";
        refId?: string;
        eventDate?: string;
        senderName?: string;
        priority?: NotificationPriority;
      },
      durationMs = 4500
    ) => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setToastMessage(nextToast);
      toastTimerRef.current = setTimeout(() => {
        setToastMessage(null);
        toastTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage(null);
  }, []);

  // Kiểm tra trạng thái quyền thông báo trình duyệt
  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPushStatus("unsupported");
      return;
    }
    const userDisabled = localStorage.getItem("isimple_push_disabled") === "true";
    if (userDisabled) {
      setPushStatus("idle");
      return;
    }
    if (Notification.permission === "granted") {
      setPushStatus("enabled");
    } else if (Notification.permission === "denied") {
      setPushStatus("denied");
    }
  }, []);

  // Lắng nghe dữ liệu Firestore hoặc Demo localStorage
  useEffect(() => {
    if (!userUid) {
      setTransactions([]);
      setEvents([]);
      setNotifications([]);
      setUsersList([]);
      setFamilies([]);
      setWorkLogs([]);
      setSavingsAccounts([]);
      setMoneyFunds([]);
      setCurrentFcmToken(null);
      return;
    }

    if (isDemoMode || !isFirebaseConfigured || !db) {
      const savedTx = localStorage.getItem(LS_TX);
      const savedEvents = localStorage.getItem(LS_EVENTS);
      const savedNotifs = localStorage.getItem(LS_NOTIFS);

      if (savedTx) {
        setTransactions(JSON.parse(savedTx));
      } else {
        const initTx = getInitialDemoTransactions(userUid);
        localStorage.setItem(LS_TX, JSON.stringify(initTx));
        setTransactions(initTx);
      }

      if (savedEvents) {
        setEvents(JSON.parse(savedEvents));
      } else {
        const initEv: CalendarEvent[] = [
          {
            id: "ev-1",
            userId: userUid,
            title: "Thanh toán hóa đơn điện nước",
            date: toISODateString(new Date()),
            note: "Nhắc nhở định kỳ hàng tháng",
            createdAt: Date.now(),
          },
        ];
        localStorage.setItem(LS_EVENTS, JSON.stringify(initEv));
        setEvents(initEv);
      }

      if (savedNotifs) {
        setNotifications(JSON.parse(savedNotifs));
      } else {
        const initNotifs = getInitialDemoNotifications(userUid);
        localStorage.setItem(LS_NOTIFS, JSON.stringify(initNotifs));
        setNotifications(initNotifs);
      }

      const savedWorkLogs = localStorage.getItem(LS_WORKLOGS);
      if (savedWorkLogs) {
        setWorkLogs(JSON.parse(savedWorkLogs));
      }
      const savedSavings = localStorage.getItem(LS_SAVINGS);
      if (savedSavings) {
        setSavingsAccounts(JSON.parse(savedSavings));
      }
      const savedFunds = localStorage.getItem(LS_FUNDS);
      if (savedFunds) {
        setMoneyFunds(JSON.parse(savedFunds));
      }
      setLoadingStates({
        transactions: false,
        events: false,
        workLogs: false,
        notifications: false,
        users: false,
        families: false,
        savings: false,
        funds: false,
      });

      const currentDemoUser = userRef.current;
      setUsersList([
        ...(currentDemoUser ? [currentDemoUser] : []),
        {
          uid: "demo-user-02",
          email: "minh.nguyen@isimple.app",
          displayName: "Nguyễn Minh",
          role: "member",
          updatedAt: Date.now(),
        },
        {
          uid: "demo-user-03",
          email: "lan.tran@isimple.app",
          displayName: "Trần Lan",
          role: "member",
          updatedAt: Date.now(),
        },
      ]);
      return;
    }

    setLoadingStates({
      transactions: true,
      events: true,
      workLogs: true,
      notifications: true,
      users: true,
      families: true,
      savings: true,
      funds: true,
    });

    // Firestore real-time subscriptions (không dùng orderBy chung với where để tránh cần Composite Index)
    const txQuery = userFamilyId
      ? query(collection(db, "transactions"), where("familyId", "==", userFamilyId))
      : query(collection(db, "transactions"), where("userId", "==", userUid));
    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as Transaction))
          .sort((a, b) => b.createdAt - a.createdAt);
        setTransactions(list);
        setLoadingStates((s) => ({ ...s, transactions: false }));
      },
      (err) => {
        console.error("Lỗi đọc transactions:", err);
        setLoadingStates((s) => ({ ...s, transactions: false }));
      }
    );

    const evQuery = userFamilyId
      ? query(collection(db, "calendar_events"), where("familyId", "==", userFamilyId))
      : query(collection(db, "calendar_events"), where("userId", "==", userUid));
    const unsubEv = onSnapshot(
      evQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as CalendarEvent))
          .sort((a, b) => b.createdAt - a.createdAt);
        setEvents(list);
        setLoadingStates((s) => ({ ...s, events: false }));
      },
      (err) => {
        console.error("Lỗi đọc calendar_events:", err);
        setLoadingStates((s) => ({ ...s, events: false }));
      }
    );

    let allNotifs: AppNotification[] = [];
    let personalNotifs: AppNotification[] = [];
    let familyNotifs: AppNotification[] = [];
    const mergeNotifications = () => {
      const merged = new Map<string, AppNotification>();
      allNotifs.forEach((n) => merged.set(n.id, n));
      personalNotifs.forEach((n) => merged.set(n.id, n));
      familyNotifs.forEach((n) => merged.set(n.id, n));
      const list = Array.from(merged.values())
        .filter((n) => !n.deletedBy?.includes(userUid))
        .filter((n) => !n.familyId || n.familyId === userFamilyId)
        .sort((a, b) => b.createdAt - a.createdAt);
      setNotifications(list);
    };

    const allNotifQuery = query(
      collection(db, "notifications"),
      where("targetUserId", "==", "all")
    );
    const unsubAllNotif = onSnapshot(
      allNotifQuery,
      (snap) => {
        allNotifs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AppNotification));
        mergeNotifications();
        setLoadingStates((s) => ({ ...s, notifications: false }));
      },
      (err) => {
        console.error("Lỗi đọc notifications (all):", err);
        setLoadingStates((s) => ({ ...s, notifications: false }));
      }
    );

    const personalNotifQuery = query(
      collection(db, "notifications"),
      where("targetUserId", "==", userUid)
    );
    const unsubPersonalNotif = onSnapshot(
      personalNotifQuery,
      (snap) => {
        personalNotifs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AppNotification));
        mergeNotifications();
        setLoadingStates((s) => ({ ...s, notifications: false }));
      },
      (err) => {
        console.error("Lỗi đọc notifications cá nhân:", err);
        setLoadingStates((s) => ({ ...s, notifications: false }));
      }
    );

    let unsubFamilyNotif: (() => void) | undefined;
    if (userFamilyId) {
      const familyNotifQuery = query(
        collection(db, "notifications"),
        where("targetUserId", "==", `family:${userFamilyId}`)
      );
      unsubFamilyNotif = onSnapshot(
        familyNotifQuery,
        (snap) => {
          familyNotifs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AppNotification));
          mergeNotifications();
          setLoadingStates((s) => ({ ...s, notifications: false }));
        },
        (err) => {
          console.error("Lỗi đọc notifications gia đình:", err);
          setLoadingStates((s) => ({ ...s, notifications: false }));
        }
      );
    }

    const isAdminOrSuper = userRole === "admin" || userRole === "super_admin";
    let unsubUsers: (() => void) | undefined;
    let unsubFamilies: (() => void) | undefined;

    if (isAdminOrSuper) {
      const usersQuery = query(collection(db, "users"));
      unsubUsers = onSnapshot(
        usersQuery,
        (snap) => {
          const list = snap.docs.map((d) => d.data() as UserProfile);
          setUsersList(list);
          setLoadingStates((s) => ({ ...s, users: false }));
        },
        (err) => {
          console.error("Lỗi đọc users:", err);
          setLoadingStates((s) => ({ ...s, users: false }));
        }
      );

      const familiesQuery = query(collection(db, "families"));
      unsubFamilies = onSnapshot(
        familiesQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...d.data() } as Family))
            .sort((a, b) => b.createdAt - a.createdAt);
          setFamilies(list);
          setLoadingStates((s) => ({ ...s, families: false }));
        },
        (err) => {
          console.error("Lỗi đọc families:", err);
          setLoadingStates((s) => ({ ...s, families: false }));
        }
      );
    } else {
      setUsersList([]);
      setFamilies([]);
      setLoadingStates((s) => ({ ...s, users: false, families: false }));
    }

    let personalLogs: WorkLog[] = [];
    let familyLogs: WorkLog[] = [];
    const mergeWorkLogs = () => {
      const byDate = new Map<string, WorkLog>();
      personalLogs.forEach((w) => byDate.set(w.date, w));
      familyLogs.forEach((w) => byDate.set(w.date, w));
      setWorkLogs(Array.from(byDate.values()));
    };

    const personalWorkLogsQuery = query(
      collection(db, "work_logs"),
      where("userId", "==", userUid)
    );
    const unsubPersonalWorkLogs = onSnapshot(
      personalWorkLogsQuery,
      (snap) => {
        personalLogs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as WorkLog));
        mergeWorkLogs();
        setLoadingStates((s) => ({ ...s, workLogs: false }));
      },
      (err) => {
        console.error("Lỗi đọc work_logs cá nhân:", err);
        setLoadingStates((s) => ({ ...s, workLogs: false }));
      }
    );

    let unsubFamilyWorkLogs: (() => void) | undefined;
    if (userFamilyId) {
      const familyWorkLogsQuery = query(
        collection(db, "work_logs"),
        where("familyId", "==", userFamilyId)
      );
      unsubFamilyWorkLogs = onSnapshot(
        familyWorkLogsQuery,
        (snap) => {
          familyLogs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as WorkLog));
          mergeWorkLogs();
          setLoadingStates((s) => ({ ...s, workLogs: false }));
        },
        (err) => {
          console.error("Lỗi đọc work_logs gia đình:", err);
          setLoadingStates((s) => ({ ...s, workLogs: false }));
        }
      );
    }

    let personalSavings: SavingsAccount[] = [];
    let familySavings: SavingsAccount[] = [];
    const mergeSavings = () => {
      const byId = new Map<string, SavingsAccount>();
      personalSavings.forEach((s) => byId.set(s.id, s));
      familySavings.forEach((s) => byId.set(s.id, s));
      const merged = Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
      setSavingsAccounts(merged);
    };

    const personalSavingsQuery = query(
      collection(db, "savings_accounts"),
      where("userId", "==", userUid)
    );
    const unsubPersonalSavings = onSnapshot(
      personalSavingsQuery,
      (snap) => {
        personalSavings = snap.docs.map((d) => ({ id: d.id, ...d.data() } as SavingsAccount));
        mergeSavings();
        setLoadingStates((s) => ({ ...s, savings: false }));
      },
      (err) => {
        console.error("Lỗi đọc tài khoản tiết kiệm cá nhân:", err);
        setLoadingStates((s) => ({ ...s, savings: false }));
      }
    );

    let unsubFamilySavings: (() => void) | undefined;
    if (userFamilyId) {
      const familySavingsQuery = query(
        collection(db, "savings_accounts"),
        where("familyId", "==", userFamilyId)
      );
      unsubFamilySavings = onSnapshot(
        familySavingsQuery,
        (snap) => {
          familySavings = snap.docs.map((d) => ({ id: d.id, ...d.data() } as SavingsAccount));
          mergeSavings();
          setLoadingStates((s) => ({ ...s, savings: false }));
        },
        (err) => {
          console.error("Lỗi đọc tài khoản tiết kiệm gia đình:", err);
          setLoadingStates((s) => ({ ...s, savings: false }));
        }
      );
    }

    const fundsQuery = userFamilyId
      ? query(collection(db, "money_funds"), where("familyId", "==", userFamilyId))
      : query(collection(db, "money_funds"), where("userId", "==", userUid));
    const unsubFunds = onSnapshot(
      fundsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as MoneyFund))
          .sort((a, b) => b.createdAt - a.createdAt);
        setMoneyFunds(list);
        setLoadingStates((s) => ({ ...s, funds: false }));
      },
      (err) => {
        console.error("Lỗi đọc quỹ tiền:", err);
        setLoadingStates((s) => ({ ...s, funds: false }));
      }
    );

    return () => {
      unsubTx();
      unsubEv();
      unsubAllNotif();
      unsubPersonalNotif();
      if (unsubFamilyNotif) unsubFamilyNotif();
      if (unsubUsers) unsubUsers();
      if (unsubFamilies) unsubFamilies();
      unsubPersonalWorkLogs();
      unsubPersonalSavings();
      if (unsubFamilySavings) unsubFamilySavings();
      unsubFunds();
      if (unsubFamilyWorkLogs) unsubFamilyWorkLogs();
    };
  }, [userUid, userFamilyId, userRole, isDemoMode]);

  // Lắng nghe Foreground FCM Messages
  useEffect(() => {
    if (isDemoMode || !isFirebaseConfigured) return;
    let unsubMsg: (() => void) | undefined;

    getFirebaseMessaging().then((messaging) => {
      if (!messaging) return;
      unsubMsg = onMessage(messaging, (payload) => {
        const title = payload.notification?.title || payload.data?.title || "Thông báo mới";
        const body = payload.notification?.body || payload.data?.body || "";
        const rawType = payload.data?.notifType;
        const notifType =
          rawType === "transaction" || rawType === "calendar_event" || rawType === "notification"
            ? rawType
            : "notification";
        const rawPriority = payload.data?.priority;
        const priority: NotificationPriority =
          rawPriority === "important" || rawPriority === "urgent" ? rawPriority : "normal";
        triggerToast(
          {
            title,
            body,
            notifType,
            refId: payload.data?.refId || undefined,
            eventDate: payload.data?.eventDate || undefined,
            senderName: payload.data?.senderName || undefined,
            priority,
          },
          5000
        );

        // Hiển thị thêm thông báo hệ thống/PWA nếu người dùng đã bật quyền nhận thông báo
        if (
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted" &&
          localStorage.getItem("isimple_push_disabled") !== "true" &&
          "serviceWorker" in navigator
        ) {
          navigator.serviceWorker.ready
            .then((reg) =>
              reg.showNotification(title, {
                body,
                icon: "/icon-192.png",
                badge: "/icon-192.png",
                tag: payload.data?.tag || `isimple-${Date.now()}`,
                data: payload.data || {},
              })
            )
            .catch(() => {});
        }
      });
    });

    return () => {
      if (unsubMsg) unsubMsg();
    };
  }, [isDemoMode, triggerToast]);

  const sendNotification = useCallback(
    async (payload: {
      title: string;
      body: string;
      targetUserId: string;
      targetUserName?: string;
      familyId?: string;
      priority: NotificationPriority;
      excludeSelfDevice?: boolean;
      notifType?: "transaction" | "calendar_event" | "notification";
      refId?: string;
      eventDate?: string;
    }) => {
      if (!user) return { ok: false, message: "Chưa đăng nhập" };

      let pushResult = "Đã lưu thông báo In-App";
      let pushSent = false;

      if (!isDemoMode && isFirebaseConfigured) {
        try {
          const token = await getIdToken();
          const res = await fetch("/api/notifications/send", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              title: payload.title,
              body: payload.body,
              targetUserId: payload.targetUserId,
              familyId: payload.familyId || "",
              excludeToken: payload.excludeSelfDevice ? currentFcmToken || undefined : undefined,
              notifType: payload.notifType || "notification",
              refId: payload.refId || "",
              eventDate: payload.eventDate || "",
              senderName: user.displayName,
              priority: payload.priority,
            }),
          });
          const json = await res.json();
          if (json.message) pushResult = json.message;
          pushSent = Boolean(json.pushSent);
        } catch {
          pushResult = "Đã lưu In-App (lỗi kết nối API Push)";
        }
      }

      const notifDoc: Omit<AppNotification, "id"> = {
        title: payload.title.trim(),
        body: payload.body.trim(),
        senderId: user.uid,
        senderName: user.displayName,
        targetUserId: payload.targetUserId,
        targetUserName: payload.targetUserName || "Tất cả người dùng",
        ...(payload.familyId ? { familyId: payload.familyId } : {}),
        priority: payload.priority,
        readBy: [user.uid],
        createdAt: Date.now(),
        pushSent,
        pushResult,
      };

      if (isDemoMode || !isFirebaseConfigured || !db) {
        const created: AppNotification = { id: `notif-${Date.now()}`, ...notifDoc };
        setNotifications((prev) => {
          const next = [created, ...prev];
          localStorage.setItem(LS_NOTIFS, JSON.stringify(next));
          return next;
        });

        if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
          new Notification(payload.title, { body: payload.body, icon: "/icon-192.png" });
        }

        if (!payload.excludeSelfDevice) {
          triggerToast({ title: payload.title, body: payload.body }, 4500);
        }
        return { ok: true, message: pushResult };
      }

      await addDoc(collection(db, "notifications"), notifDoc);
      return { ok: true, message: pushResult };
    },
    [user, isDemoMode, currentFcmToken, getIdToken, triggerToast]
  );

  const addTransaction = useCallback(
    async (data: Omit<Transaction, "id" | "userId" | "createdAt">) => {
      if (!user) return;
      const newTx: Omit<Transaction, "id"> = {
        ...data,
        userId: user.uid,
        createdByName: user.displayName,
        ...(user.familyId ? { familyId: user.familyId } : {}),
        createdAt: Date.now(),
      };

      let txId = "";
      if (isDemoMode || !isFirebaseConfigured || !db) {
        const created: Transaction = { id: `tx-${Date.now()}`, ...newTx };
        txId = created.id;
        setTransactions((prev) => {
          const next = [created, ...prev];
          localStorage.setItem(LS_TX, JSON.stringify(next));
          return next;
        });
      } else {
        const docRef = await addDoc(collection(db, "transactions"), newTx);
        txId = docRef.id;
      }

      // Chỉ bắn thông báo cho các thành viên cùng Gia đình (nếu chưa có gia đình thì không bắn cho người ngoài)
      if (user.familyId) {
        const typeLabel = data.type === "income" ? "Thu mới" : "Chi mới";
        const sign = data.type === "income" ? "+" : "-";
        void sendNotification({
          title: `${typeLabel}: ${sign}${formatVND(data.amount)} (${data.category})`,
          body: `${user.displayName} vừa tạo ${data.type === "income" ? "khoản thu" : "khoản chi"} ${formatVND(data.amount)}${data.note ? ` - ${data.note}` : ""}`,
          targetUserId: `family:${user.familyId}`,
          targetUserName: user.familyName || "Gia đình",
          familyId: user.familyId,
          priority: "normal",
          excludeSelfDevice: true,
          notifType: "transaction",
          refId: txId,
        }).catch((err) => console.error("Lỗi gửi thông báo nền:", err));
      }
    },
    [user, isDemoMode, sendNotification]
  );

  const adjustFundByDelta = useCallback(
    async (
      fundId: string,
      delta: number,
      action: FundHistoryAction,
      noteText?: string
    ) => {
      if (!user || !fundId || delta === 0) return;
      const targetFund = moneyFunds.find((f) => f.id === fundId);
      if (!targetFund) return;
      const now = Date.now();
      const nextBalance = Math.max(0, Math.round(targetFund.amount + delta));
      const historyItem: FundHistoryItem = {
        id: `fh-${now}-${Math.random().toString(36).slice(2, 6)}`,
        action,
        amount: Math.abs(Math.round(delta)),
        balanceAfter: nextBalance,
        ...(noteText ? { note: noteText } : {}),
        actorName: user.displayName,
        createdAt: now,
      };
      const nextHistory = [historyItem, ...(targetFund.history || [])].slice(0, 40);
      const patch = {
        amount: nextBalance,
        history: nextHistory,
        updatedBy: user.uid,
        updatedByName: user.displayName,
        updatedAt: now,
      };

      if (isDemoMode || !isFirebaseConfigured || !db) {
        setMoneyFunds((prev) => {
          const next = prev.map((f) => (f.id === fundId ? { ...f, ...patch } : f));
          localStorage.setItem(LS_FUNDS, JSON.stringify(next));
          return next;
        });
        return;
      }

      await updateDoc(doc(db, "money_funds", fundId), patch).catch((err) =>
        console.error("Lỗi đồng bộ số dư quỹ:", err)
      );
    },
    [user, isDemoMode, moneyFunds]
  );

  const updateTransaction = useCallback(
    async (
      id: string,
      data: Partial<
        Pick<Transaction, "type" | "amount" | "category" | "note" | "date" | "fundId" | "fundName">
      >
    ) => {
      if (!user) return;
      const oldTx = transactions.find((t) => t.id === id);
      const nextType = data.type ?? oldTx?.type ?? "expense";
      const nextAmount = data.amount ?? oldTx?.amount ?? 0;
      const nextCategory = data.category ?? oldTx?.category ?? "";
      const nextNote = data.note ?? oldTx?.note ?? "";
      const nextFundId =
        data.fundId !== undefined ? data.fundId || undefined : oldTx?.fundId;

      const patchBase: Record<string, unknown> = {
        ...data,
        updatedBy: user.uid,
        updatedByName: user.displayName,
        updatedAt: Date.now(),
      };

      if (isDemoMode || !isFirebaseConfigured || !db) {
        setTransactions((prev) => {
          const next = prev.map((item) => {
            if (item.id !== id) return item;
            const updated: Transaction = { ...item, ...patchBase } as Transaction;
            if (data.fundId === "" || nextType === "income") {
              delete updated.fundId;
              delete updated.fundName;
            }
            return updated;
          });
          localStorage.setItem(LS_TX, JSON.stringify(next));
          return next;
        });
      } else {
        const firestorePatch = { ...patchBase };
        if (data.fundId === "" || nextType === "income") {
          firestorePatch.fundId = deleteField();
          firestorePatch.fundName = deleteField();
        }
        await updateDoc(doc(db, "transactions", id), firestorePatch);
      }

      // Đồng bộ lại số dư Quỹ nếu giao dịch có liên kết quỹ
      if (oldTx) {
        const oldFundId = oldTx.type === "expense" ? oldTx.fundId : undefined;
        const resolvedNextFundId = nextType === "expense" ? nextFundId : undefined;
        const desc = `${nextCategory}${nextNote ? ` - ${nextNote}` : ""}`;

        if (oldFundId && oldFundId === resolvedNextFundId) {
          const diff = nextAmount - oldTx.amount;
          if (diff !== 0) {
            await adjustFundByDelta(
              oldFundId,
              -diff,
              diff > 0 ? "spend" : "add",
              `Sửa giao dịch: ${desc}`
            );
          }
        } else {
          if (oldFundId) {
            await adjustFundByDelta(
              oldFundId,
              oldTx.amount,
              "add",
              `Hoàn quỹ (sửa giao dịch): ${oldTx.category}${oldTx.note ? ` - ${oldTx.note}` : ""}`
            );
          }
          if (resolvedNextFundId) {
            await adjustFundByDelta(
              resolvedNextFundId,
              -nextAmount,
              "spend",
              desc
            );
          }
        }
      }
    },
    [user, isDemoMode, transactions, adjustFundByDelta]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      const targetTx = transactions.find((t) => t.id === id);

      if (isDemoMode || !isFirebaseConfigured || !db) {
        setTransactions((prev) => {
          const next = prev.filter((item) => item.id !== id);
          localStorage.setItem(LS_TX, JSON.stringify(next));
          return next;
        });
      } else {
        await deleteDoc(doc(db, "transactions", id));
      }

      if (targetTx && targetTx.type === "expense" && targetTx.fundId) {
        await adjustFundByDelta(
          targetTx.fundId,
          targetTx.amount,
          "add",
          `Hoàn quỹ (xóa giao dịch): ${targetTx.category}${targetTx.note ? ` - ${targetTx.note}` : ""}`
        );
      }
    },
    [isDemoMode, transactions, adjustFundByDelta]
  );

  const addCalendarEvent = useCallback(
    async (data: Omit<CalendarEvent, "id" | "userId" | "createdAt">) => {
      if (!user) return;
      const newEv: Omit<CalendarEvent, "id"> = {
        ...data,
        userId: user.uid,
        createdByName: user.displayName,
        ...(user.familyId ? { familyId: user.familyId } : {}),
        createdAt: Date.now(),
      };

      let eventId = "";
      if (isDemoMode || !isFirebaseConfigured || !db) {
        const created: CalendarEvent = { id: `ev-${Date.now()}`, ...newEv };
        eventId = created.id;
        setEvents((prev) => {
          const next = [created, ...prev];
          localStorage.setItem(LS_EVENTS, JSON.stringify(next));
          return next;
        });
      } else {
        const docRef = await addDoc(collection(db, "calendar_events"), newEv);
        eventId = docRef.id;
      }

      // Chỉ bắn thông báo sự kiện cho các thành viên cùng Gia đình
      if (user.familyId) {
        const displayDate = data.date.split("-").reverse().join("/");
        void sendNotification({
          title: `Sự kiện mới: ${data.title}`,
          body: `${user.displayName} vừa thêm sự kiện ngày ${displayDate}${data.note ? ` - ${data.note}` : ""}`,
          targetUserId: `family:${user.familyId}`,
          targetUserName: user.familyName || "Gia đình",
          familyId: user.familyId,
          priority: "important",
          excludeSelfDevice: true,
          notifType: "calendar_event",
          refId: eventId,
          eventDate: data.date,
        }).catch((err) => console.error("Lỗi gửi thông báo nền:", err));
      }
    },
    [user, isDemoMode, sendNotification]
  );

  const updateCalendarEvent = useCallback(
    async (
      id: string,
      data: Partial<
        Pick<
          CalendarEvent,
          "title" | "note" | "date" | "isSolarRecurring" | "isLunarRecurring" | "lunarDay" | "lunarMonth"
        >
      >
    ) => {
      if (!user) return;
      const patch = {
        ...data,
        updatedBy: user.uid,
        updatedByName: user.displayName,
        updatedAt: Date.now(),
      };
      if (isDemoMode || !isFirebaseConfigured || !db) {
        setEvents((prev) => {
          const next = prev.map((item) => {
            if (item.id !== id) return item;
            const updated: CalendarEvent = { ...item, ...patch };
            if (data.isSolarRecurring === false) delete updated.isSolarRecurring;
            if (data.isLunarRecurring === false) {
              delete updated.isLunarRecurring;
              delete updated.lunarDay;
              delete updated.lunarMonth;
            }
            return updated;
          });
          localStorage.setItem(LS_EVENTS, JSON.stringify(next));
          return next;
        });
        return;
      }
      const firestorePatch: Record<string, unknown> = { ...patch };
      if (data.isSolarRecurring === false) firestorePatch.isSolarRecurring = deleteField();
      if (data.isLunarRecurring === false) {
        firestorePatch.isLunarRecurring = deleteField();
        firestorePatch.lunarDay = deleteField();
        firestorePatch.lunarMonth = deleteField();
      }
      await updateDoc(doc(db, "calendar_events", id), firestorePatch);
    },
    [user, isDemoMode]
  );

  const deleteCalendarEvent = useCallback(
    async (id: string) => {
      if (isDemoMode || !isFirebaseConfigured || !db) {
        setEvents((prev) => {
          const next = prev.filter((item) => item.id !== id);
          localStorage.setItem(LS_EVENTS, JSON.stringify(next));
          return next;
        });
        return;
      }
      await deleteDoc(doc(db, "calendar_events", id));
    },
    [isDemoMode]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      if (!user) return;
      if (isDemoMode || !isFirebaseConfigured || !db) {
        setNotifications((prev) => {
          const next = prev.map((n) =>
            n.id === id && !n.readBy.includes(user.uid)
              ? { ...n, readBy: [...n.readBy, user.uid] }
              : n
          );
          localStorage.setItem(LS_NOTIFS, JSON.stringify(next));
          return next;
        });
        return;
      }

      await updateDoc(doc(db, "notifications", id), {
        readBy: arrayUnion(user.uid),
      });
    },
    [user, isDemoMode]
  );

  const checkAllRecipientsDeleted = useCallback(
    async (
      n: AppNotification,
      famCache: Map<string, string[]>,
      allUsersCache: { value: string[] | null }
    ): Promise<boolean> => {
      if (!user || !db) return false;
      const nextDeletedBy = new Set([...(n.deletedBy || []), user.uid]);

      const getFamilyMembers = async (famId: string): Promise<string[]> => {
        if (famCache.has(famId)) return famCache.get(famId)!;
        const fromState = families.find((f) => f.id === famId)?.memberIds;
        if (fromState && fromState.length > 0) {
          famCache.set(famId, fromState);
          return fromState;
        }
        const famSnap = await getDoc(doc(db!, "families", famId)).catch(() => null);
        const ids = famSnap?.exists()
          ? ((famSnap.data()?.memberIds as string[] | undefined) || [])
          : [];
        famCache.set(famId, ids);
        return ids;
      };

      const getAllUserIds = async (): Promise<string[]> => {
        if (allUsersCache.value) return allUsersCache.value;
        if (usersList.length > 0) {
          const ids = usersList.map((u) => u.uid);
          allUsersCache.value = ids;
          return ids;
        }
        const snap = await getDocs(collection(db!, "users")).catch(() => null);
        const ids = snap ? snap.docs.map((d) => d.id) : [];
        allUsersCache.value = ids;
        return ids;
      };

      let recipientIds: string[] = [];
      if (n.targetUserId.startsWith("family:")) {
        recipientIds = await getFamilyMembers(n.targetUserId.slice("family:".length));
      } else if (n.targetUserId === "all") {
        recipientIds = n.familyId
          ? await getFamilyMembers(n.familyId)
          : await getAllUserIds();
      }

      return (
        recipientIds.length > 0 &&
        recipientIds.every((uid) => nextDeletedBy.has(uid))
      );
    },
    [user, families, usersList]
  );

  const deleteNotification = useCallback(
    async (id: string) => {
      if (!user) return;
      const target = notifications.find((n) => n.id === id);
      const isShared = target
        ? target.targetUserId === "all" || target.targetUserId.startsWith("family:")
        : false;
      const isAdminOrSuper = user.role === "admin" || user.role === "super_admin";

      if (isDemoMode || !isFirebaseConfigured || !db) {
        setNotifications((prev) => {
          const next = prev.filter((n) => n.id !== id);
          localStorage.setItem(LS_NOTIFS, JSON.stringify(next));
          return next;
        });
        return;
      }

      let shouldDeleteDoc = isAdminOrSuper || !isShared;
      if (!shouldDeleteDoc && target) {
        shouldDeleteDoc = await checkAllRecipientsDeleted(
          target,
          new Map(),
          { value: null }
        );
      }

      try {
        if (shouldDeleteDoc) {
          await deleteDoc(doc(db, "notifications", id));
        } else {
          await updateDoc(doc(db, "notifications", id), {
            deletedBy: arrayUnion(user.uid),
          });
        }
      } catch (err) {
        console.error("Lỗi xóa thông báo:", err);
        triggerToast(
          { title: "Không thể xóa thông báo", body: "Vui lòng thử lại.", variant: "error" },
          4000
        );
      }
    },
    [user, isDemoMode, notifications, checkAllRecipientsDeleted]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!user) return;
    const unread = notifications.filter((n) => !n.readBy.includes(user.uid));
    if (unread.length === 0) return;

    if (isDemoMode || !isFirebaseConfigured || !db) {
      setNotifications((prev) => {
        const next = prev.map((n) =>
          n.readBy.includes(user.uid) ? n : { ...n, readBy: [...n.readBy, user.uid] }
        );
        localStorage.setItem(LS_NOTIFS, JSON.stringify(next));
        return next;
      });
      return;
    }

    for (let i = 0; i < unread.length; i += 450) {
      const chunk = unread.slice(i, i + 450);
      const batch = writeBatch(db);
      chunk.forEach((n) => {
        batch.update(doc(db!, "notifications", n.id), {
          readBy: arrayUnion(user.uid),
        });
      });
      await batch.commit();
    }
  }, [user, isDemoMode, notifications]);

  const deleteAllNotifications = useCallback(async () => {
    if (!user || notifications.length === 0) return;
    const isAdminOrSuper = user.role === "admin" || user.role === "super_admin";

    if (isDemoMode || !isFirebaseConfigured || !db) {
      setNotifications([]);
      localStorage.setItem(LS_NOTIFS, JSON.stringify([]));
      return;
    }

    const famCache = new Map<string, string[]>();
    const allUsersCache: { value: string[] | null } = { value: null };
    const deleteFlags = await Promise.all(
      notifications.map(async (n) => {
        const isShared =
          n.targetUserId === "all" || n.targetUserId.startsWith("family:");
        if (isAdminOrSuper || !isShared) return true;
        return checkAllRecipientsDeleted(n, famCache, allUsersCache);
      })
    );

    for (let i = 0; i < notifications.length; i += 450) {
      const chunk = notifications.slice(i, i + 450);
      const batch = writeBatch(db);
      chunk.forEach((n, idx) => {
        const ref = doc(db!, "notifications", n.id);
        if (deleteFlags[i + idx]) {
          batch.delete(ref);
        } else {
          batch.update(ref, { deletedBy: arrayUnion(user.uid) });
        }
      });
      await batch.commit();
    }
  }, [user, isDemoMode, notifications, checkAllRecipientsDeleted]);

  const showToast = useCallback(
    (title: string, body: string, variant: "info" | "success" | "error" = "info") => {
      triggerToast({ title, body, variant }, 4500);
    },
    [triggerToast]
  );

  const enableWebPush = useCallback(async (silent = false) => {
    if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
      setPushStatus("unsupported");
      const msg = "Trình duyệt không hỗ trợ hoặc cần chạy qua HTTPS / localhost để bật thông báo.";
      if (!silent) showToast("Không thể bật thông báo", msg);
      return { ok: false, message: msg };
    }

    let permission = Notification.permission;
    if (permission !== "granted") {
      permission = await Notification.requestPermission();
    }

    if (permission !== "granted") {
      setPushStatus("denied");
      const msg = "Trình duyệt đang chặn thông báo. Hãy vào Cài đặt trang web → Cho phép Thông báo.";
      if (!silent) showToast("Bị chặn quyền thông báo", msg);
      return { ok: false, message: msg };
    }

    if (typeof window !== "undefined") {
      localStorage.removeItem("isimple_push_disabled");
    }

    if (isDemoMode || !isFirebaseConfigured || !db || !userUid) {
      setPushStatus("enabled");
      const msg = "Đã bật thông báo trên thiết bị này.";
      if (!silent) showToast("Thông báo", msg);
      return { ok: true, message: msg };
    }

    try {
      const swParams = new URLSearchParams({
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
        messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
      });

      const registration = await navigator.serviceWorker.register(
        `/firebase-messaging-sw.js?${swParams.toString()}`
      );
      await navigator.serviceWorker.ready;

      const messaging = await getFirebaseMessaging();
      if (!messaging) {
        setPushStatus("unsupported");
        const msg = "Thiết bị không hỗ trợ Firebase Messaging.";
        if (!silent) showToast("Không hỗ trợ Push", msg);
        return { ok: false, message: msg };
      }

      const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
      const token = await getToken(messaging, {
        vapidKey,
        serviceWorkerRegistration: registration,
      });

      if (token) {
        setCurrentFcmToken(token);
        setPushStatus("enabled");
        if (typeof window !== "undefined") {
          localStorage.setItem("isimple_fcm_token", token);
        }
        await setDoc(
          doc(db, "users", userUid),
          {
            fcmToken: token,
            fcmTokens: arrayUnion(token),
            updatedAt: Date.now(),
          },
          { merge: true }
        );
        const msg = "Đã bật nhận thông báo cho thiết bị này!";
        if (!silent) showToast("Thông báo", msg);
        return { ok: true, message: msg };
      }

      setPushStatus("idle");
      const msg = "Không lấy được FCM Token. Kiểm tra lại NEXT_PUBLIC_FIREBASE_VAPID_KEY.";
      if (!silent) showToast("Lỗi cấu hình Push", msg);
      return { ok: false, message: msg };
    } catch (err) {
      console.error("Lỗi đăng ký FCM:", err);
      setPushStatus("idle");
      const msg = "Không thể đăng ký FCM Token. Kiểm tra kết nối hoặc VAPID Key.";
      if (!silent) showToast("Lỗi bật thông báo", msg);
      return { ok: false, message: msg };
    }
  }, [userUid, isDemoMode, showToast]);

  const disableWebPush = useCallback(async () => {
    if (typeof window !== "undefined") {
      localStorage.setItem("isimple_push_disabled", "true");
      localStorage.removeItem("isimple_fcm_token");
    }
    setPushStatus("idle");

    if (isDemoMode || !isFirebaseConfigured || !db || !user) {
      const msg = "Đã tắt nhận thông báo trên thiết bị này.";
      showToast("Thông báo", msg);
      return { ok: true, message: msg };
    }

    try {
      const messaging = await getFirebaseMessaging();
      if (messaging) {
        await deleteToken(messaging).catch(() => {});
      }
      if (currentFcmToken) {
        await setDoc(
          doc(db, "users", user.uid),
          {
            fcmTokens: arrayRemove(currentFcmToken),
            fcmToken: null,
            updatedAt: Date.now(),
          },
          { merge: true }
        );
        setCurrentFcmToken(null);
      } else {
        await setDoc(
          doc(db, "users", user.uid),
          { fcmToken: null, updatedAt: Date.now() },
          { merge: true }
        );
      }
      const msg = "Đã tắt nhận thông báo trên thiết bị này.";
      showToast("Thông báo", msg);
      return { ok: true, message: msg };
    } catch (err) {
      console.error("Lỗi khi tắt FCM:", err);
      const msg = "Đã tắt nhận thông báo trên thiết bị này.";
      showToast("Thông báo", msg);
      return { ok: true, message: msg };
    }
  }, [user, isDemoMode, currentFcmToken, showToast]);

  const callAdminApi = useCallback(
    async (
      endpoint: string,
      method: "POST" | "PATCH" | "DELETE",
      payload: Record<string, unknown>
    ): Promise<{ ok: boolean; message: string; data?: Record<string, unknown> }> => {
      try {
        const token = await getIdToken();
        if (!token) return { ok: false, message: "Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại." };

        const res = await fetch(endpoint, {
          method,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });

        const rawText = await res.text();
        let data: { ok?: boolean; message?: string; error?: string } = {};
        try {
          data = JSON.parse(rawText);
        } catch {
          return {
            ok: false,
            message: `Lỗi máy chủ (${res.status}). Vui lòng kiểm tra log server hoặc khởi động lại dev server.`,
          };
        }

        if (!res.ok || !data.ok) {
          return {
            ok: false,
            message: data.error || `Yêu cầu thất bại (HTTP ${res.status}).`,
          };
        }

        return { ok: true, message: data.message || "Thao tác thành công.", data };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Không thể kết nối tới API.";
        return { ok: false, message };
      }
    },
    [getIdToken]
  );

  const callAdminUsersApi = useCallback(
    (method: "POST" | "PATCH" | "DELETE", payload: Record<string, unknown>) =>
      callAdminApi("/api/admin/users", method, payload),
    [callAdminApi]
  );

  const createFamily = useCallback(
    async (payload: { name: string; memberIds: string[] }) => {
      if (isDemoMode || !isFirebaseConfigured) {
        const fam: Family = {
          id: `fam-${Date.now()}`,
          name: payload.name.trim(),
          memberIds: payload.memberIds,
          createdBy: user?.uid || "demo",
          createdByName: user?.displayName || "Super Admin",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        setFamilies((prev) => [fam, ...prev]);
        setUsersList((prev) =>
          prev.map((u) =>
            payload.memberIds.includes(u.uid)
              ? { ...u, familyId: fam.id, familyName: fam.name }
              : u
          )
        );
        return { ok: true, message: "Đã tạo gia đình (Chế độ Demo)." };
      }
      return callAdminApi("/api/admin/families", "POST", payload);
    },
    [isDemoMode, user, callAdminApi]
  );

  const updateFamily = useCallback(
    async (payload: { id: string; name: string; memberIds: string[] }) => {
      if (isDemoMode || !isFirebaseConfigured) {
        setFamilies((prev) =>
          prev.map((f) =>
            f.id === payload.id
              ? { ...f, name: payload.name.trim(), memberIds: payload.memberIds, updatedAt: Date.now() }
              : f
          )
        );
        setUsersList((prev) =>
          prev.map((u) => {
            if (payload.memberIds.includes(u.uid)) {
              return { ...u, familyId: payload.id, familyName: payload.name.trim() };
            }
            if (u.familyId === payload.id) {
              return { ...u, familyId: undefined, familyName: undefined };
            }
            return u;
          })
        );
        return { ok: true, message: "Đã cập nhật gia đình (Chế độ Demo)." };
      }
      return callAdminApi("/api/admin/families", "PATCH", payload);
    },
    [isDemoMode, callAdminApi]
  );

  const deleteFamily = useCallback(
    async (id: string) => {
      if (isDemoMode || !isFirebaseConfigured) {
        setFamilies((prev) => prev.filter((f) => f.id !== id));
        setUsersList((prev) =>
          prev.map((u) =>
            u.familyId === id ? { ...u, familyId: undefined, familyName: undefined } : u
          )
        );
        return { ok: true, message: "Đã xóa gia đình (Chế độ Demo)." };
      }
      return callAdminApi("/api/admin/families", "DELETE", { id });
    },
    [isDemoMode, callAdminApi]
  );

  const createManagedUser = useCallback(
    async (payload: {
      displayName: string;
      email: string;
      password: string;
      role: UserRole;
    }): Promise<{ ok: boolean; message: string }> => {
      if (isDemoMode || !isFirebaseConfigured) {
        const newUser: UserProfile = {
          uid: `demo-user-${Date.now()}`,
          displayName: payload.displayName.trim(),
          email: payload.email.trim(),
          role: payload.role,
          updatedAt: Date.now(),
        };
        setUsersList((prev) => [newUser, ...prev]);
        return { ok: true, message: "Đã tạo người dùng mới (Chế độ Demo)." };
      }

      return callAdminUsersApi("POST", payload);
    },
    [isDemoMode, callAdminUsersApi]
  );

  const updateManagedUser = useCallback(
    async (payload: {
      uid: string;
      displayName: string;
      email?: string;
      password?: string;
      role: UserRole;
    }): Promise<{ ok: boolean; message: string }> => {
      if (isDemoMode || !isFirebaseConfigured) {
        setUsersList((prev) =>
          prev.map((u) =>
            u.uid === payload.uid
              ? {
                  ...u,
                  displayName: payload.displayName.trim(),
                  email: payload.email?.trim() || u.email,
                  role: payload.role,
                  updatedAt: Date.now(),
                }
              : u
          )
        );
        return { ok: true, message: "Đã cập nhật người dùng (Chế độ Demo)." };
      }

      return callAdminUsersApi("PATCH", payload);
    },
    [isDemoMode, callAdminUsersApi]
  );

  const deleteManagedUser = useCallback(
    async (uid: string): Promise<{ ok: boolean; message: string }> => {
      if (isDemoMode || !isFirebaseConfigured) {
        setUsersList((prev) => prev.filter((u) => u.uid !== uid));
        return { ok: true, message: "Đã xóa người dùng (Chế độ Demo)." };
      }

      return callAdminUsersApi("DELETE", { uid });
    },
    [isDemoMode, callAdminUsersApi]
  );

  // Đồng bộ FCM token 1 lần khi mở app nếu đã bật sẵn
  useEffect(() => {
    if (
      pushStatus === "enabled" &&
      !currentFcmToken &&
      userUid &&
      !isDemoMode &&
      isFirebaseConfigured
    ) {
      enableWebPush(true).catch(() => {});
    }
  }, [pushStatus, currentFcmToken, userUid, isDemoMode, enableWebPush]);

  const saveWorkLog = useCallback(
    async (payload: { date: string; isDayOff: boolean; otHours: number }) => {
      if (!user) return;
      const scopeKey = user.familyId || user.uid;
      const docId = `${scopeKey}_${payload.date}`;
      const cleanHours = Math.max(0, Number(payload.otHours) || 0);

      if (isDemoMode || !isFirebaseConfigured || !db) {
        setWorkLogs((prev) => {
          const filtered = prev.filter((w) => w.date !== payload.date);
          const next =
            !payload.isDayOff && cleanHours <= 0
              ? filtered
              : [
                  ...filtered,
                  {
                    id: docId,
                    userId: user.uid,
                    ...(user.familyId ? { familyId: user.familyId } : {}),
                    createdByName: user.displayName,
                    updatedBy: user.uid,
                    updatedByName: user.displayName,
                    date: payload.date,
                    isDayOff: payload.isDayOff,
                    otHours: cleanHours,
                    updatedAt: Date.now(),
                  },
                ];
          localStorage.setItem(LS_WORKLOGS, JSON.stringify(next));
          return next;
        });
        return;
      }

      if (!payload.isDayOff && cleanHours <= 0) {
        await deleteDoc(doc(db, "work_logs", docId)).catch(() => {});
        return;
      }

      await setDoc(
        doc(db, "work_logs", docId),
        {
          id: docId,
          userId: user.uid,
          ...(user.familyId ? { familyId: user.familyId } : {}),
          createdByName: user.displayName,
          updatedBy: user.uid,
          updatedByName: user.displayName,
          date: payload.date,
          isDayOff: payload.isDayOff,
          otHours: cleanHours,
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    },
    [user, isDemoMode]
  );

  const addSavingsAccount = useCallback(
    async (
      data: Omit<SavingsAccount, "id" | "userId" | "createdAt" | "createdByName">
    ) => {
      if (!user) return { ok: false, message: "Chưa đăng nhập" };
      const resolvedFamilyId =
        data.familyId !== undefined ? data.familyId || undefined : user.familyId;
      const cleanItem: Omit<SavingsAccount, "id"> = {
        name: data.name?.trim() || "Tài khoản tiết kiệm",
        principal: Math.max(0, Math.round(data.principal)),
        annualRate: Math.max(0, Number(data.annualRate) || 0),
        startDate: data.startDate,
        userId: user.uid,
        createdByName: user.displayName,
        ...(resolvedFamilyId ? { familyId: resolvedFamilyId } : {}),
        createdAt: Date.now(),
      };

      if (isDemoMode || !isFirebaseConfigured || !db) {
        const created: SavingsAccount = { id: `sav-${Date.now()}`, ...cleanItem };
        setSavingsAccounts((prev) => {
          const next = [created, ...prev];
          localStorage.setItem(LS_SAVINGS, JSON.stringify(next));
          return next;
        });
        return { ok: true, message: "Đã tạo tài khoản tiết kiệm." };
      }

      try {
        await addDoc(collection(db, "savings_accounts"), cleanItem);
        return { ok: true, message: "Đã lưu tài khoản tiết kiệm vào database." };
      } catch (err) {
        console.error("Lỗi lưu tài khoản tiết kiệm:", err);
        return { ok: false, message: "Không thể lưu vào database. Kiểm tra quyền Firestore." };
      }
    },
    [user, isDemoMode]
  );

  const updateSavingsAccount = useCallback(
    async (
      id: string,
      data: Partial<Pick<SavingsAccount, "name" | "principal" | "annualRate" | "startDate" | "familyId">>
    ) => {
      if (!user) return { ok: false, message: "Chưa đăng nhập" };
      const basePatch = {
        ...(data.name !== undefined ? { name: data.name.trim() || "Tài khoản tiết kiệm" } : {}),
        ...(data.principal !== undefined ? { principal: Math.max(0, Math.round(data.principal)) } : {}),
        ...(data.annualRate !== undefined ? { annualRate: Math.max(0, Number(data.annualRate) || 0) } : {}),
        ...(data.startDate !== undefined ? { startDate: data.startDate } : {}),
        updatedAt: Date.now(),
      };

      if (isDemoMode || !isFirebaseConfigured || !db) {
        setSavingsAccounts((prev) => {
          const next = prev.map((item) => {
            if (item.id !== id) return item;
            const updated: SavingsAccount = { ...item, ...basePatch };
            if (data.familyId !== undefined) {
              if (data.familyId) {
                updated.familyId = data.familyId;
              } else {
                delete updated.familyId;
              }
            }
            return updated;
          });
          localStorage.setItem(LS_SAVINGS, JSON.stringify(next));
          return next;
        });
        return { ok: true, message: "Đã cập nhật tài khoản tiết kiệm." };
      }

      try {
        const firestorePatch = {
          ...basePatch,
          ...(data.familyId !== undefined
            ? { familyId: data.familyId ? data.familyId : deleteField() }
            : {}),
        };
        await updateDoc(doc(db, "savings_accounts", id), firestorePatch);
        return { ok: true, message: "Đã cập nhật tài khoản tiết kiệm." };
      } catch (err) {
        console.error("Lỗi cập nhật tài khoản tiết kiệm:", err);
        return { ok: false, message: "Không thể cập nhật database. Kiểm tra quyền Firestore." };
      }
    },
    [user, isDemoMode]
  );

  const deleteSavingsAccount = useCallback(
    async (id: string) => {
      if (isDemoMode || !isFirebaseConfigured || !db) {
        setSavingsAccounts((prev) => {
          const next = prev.filter((item) => item.id !== id);
          localStorage.setItem(LS_SAVINGS, JSON.stringify(next));
          return next;
        });
        return { ok: true, message: "Đã xóa tài khoản tiết kiệm." };
      }

      try {
        await deleteDoc(doc(db, "savings_accounts", id));
        return { ok: true, message: "Đã xóa tài khoản tiết kiệm." };
      } catch (err) {
        console.error("Lỗi xóa tài khoản tiết kiệm:", err);
        return { ok: false, message: "Không thể xóa khỏi database. Kiểm tra quyền Firestore." };
      }
    },
    [isDemoMode]
  );

  // CRUD Quỹ (hũ tiền)
  const addMoneyFund = useCallback(
    async (data: { name: string; amount: number; note?: string }) => {
      if (!user) return;
      const now = Date.now();
      const initialAmount = Math.max(0, Math.round(data.amount || 0));
      const initialHistory: FundHistoryItem[] = [
        {
          id: `fh-${now}`,
          action: "create",
          amount: initialAmount,
          balanceAfter: initialAmount,
          note: "Tạo quỹ mới",
          actorName: user.displayName,
          createdAt: now,
        },
      ];
      const cleanItem = {
        name: data.name.trim() || "Quỹ chung",
        amount: initialAmount,
        note: data.note?.trim() || "",
        history: initialHistory,
        userId: user.uid,
        createdByName: user.displayName,
        ...(user.familyId ? { familyId: user.familyId } : {}),
        createdAt: now,
      };

      if (isDemoMode || !isFirebaseConfigured || !db) {
        const created: MoneyFund = { id: `fund-${now}`, ...cleanItem };
        setMoneyFunds((prev) => {
          const next = [created, ...prev];
          localStorage.setItem(LS_FUNDS, JSON.stringify(next));
          return next;
        });
        return;
      }

      try {
        await addDoc(collection(db, "money_funds"), cleanItem);
      } catch (err) {
        console.error("Lỗi tạo quỹ:", err);
        showToast("Không thể tạo quỹ", "Kiểm tra kết nối hoặc quyền Firestore.", "error");
      }
    },
    [user, isDemoMode, showToast]
  );

  const updateMoneyFund = useCallback(
    async (
      id: string,
      data: Partial<Pick<MoneyFund, "name" | "amount" | "note">> & {
        historyEntry?: {
          action: FundHistoryAction;
          amount: number;
          balanceAfter: number;
          note?: string;
        };
      }
    ) => {
      if (!user) return;
      const now = Date.now();
      const existingFund = moneyFunds.find((f) => f.id === id);
      const nextHistory = data.historyEntry
        ? [
            {
              id: `fh-${now}`,
              action: data.historyEntry.action,
              amount: Math.max(0, Math.round(data.historyEntry.amount)),
              balanceAfter: Math.max(0, Math.round(data.historyEntry.balanceAfter)),
              ...(data.historyEntry.note ? { note: data.historyEntry.note } : {}),
              actorName: user.displayName,
              createdAt: now,
            },
            ...(existingFund?.history || []),
          ].slice(0, 40)
        : undefined;

      const patch = {
        ...(data.name !== undefined ? { name: data.name.trim() || "Quỹ chung" } : {}),
        ...(data.amount !== undefined ? { amount: Math.max(0, Math.round(data.amount)) } : {}),
        ...(data.note !== undefined ? { note: data.note.trim() } : {}),
        ...(nextHistory !== undefined ? { history: nextHistory } : {}),
        updatedBy: user.uid,
        updatedByName: user.displayName,
        updatedAt: now,
      };

      if (isDemoMode || !isFirebaseConfigured || !db) {
        setMoneyFunds((prev) => {
          const next = prev.map((item) => (item.id === id ? { ...item, ...patch } : item));
          localStorage.setItem(LS_FUNDS, JSON.stringify(next));
          return next;
        });
        return;
      }

      try {
        await updateDoc(doc(db, "money_funds", id), patch);
      } catch (err) {
        console.error("Lỗi cập nhật quỹ:", err);
        showToast("Không thể cập nhật quỹ", "Kiểm tra kết nối hoặc quyền Firestore.", "error");
      }
    },
    [user, isDemoMode, moneyFunds, showToast]
  );

  const deleteMoneyFund = useCallback(
    async (id: string) => {
      if (isDemoMode || !isFirebaseConfigured || !db) {
        setMoneyFunds((prev) => {
          const next = prev.filter((item) => item.id !== id);
          localStorage.setItem(LS_FUNDS, JSON.stringify(next));
          return next;
        });
        return;
      }

      try {
        await deleteDoc(doc(db, "money_funds", id));
      } catch (err) {
        console.error("Lỗi xóa quỹ:", err);
        showToast("Không thể xóa quỹ", "Kiểm tra kết nối hoặc quyền Firestore.", "error");
      }
    },
    [isDemoMode, showToast]
  );

  const unreadCount = user
    ? notifications.filter(
        (n) =>
          (n.targetUserId === "all" ||
            n.targetUserId === user.uid ||
            (Boolean(user.familyId) && n.targetUserId === `family:${user.familyId}`)) &&
          !n.readBy.includes(user.uid)
      ).length
    : 0;

  return {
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
  };
}
