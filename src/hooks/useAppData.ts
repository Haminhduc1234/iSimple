"use client";

import { useCallback, useEffect, useState } from "react";
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getToken, onMessage } from "firebase/messaging";
import { db, getFirebaseMessaging, isFirebaseConfigured } from "@/lib/firebase";
import { toISODateString } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";
import {
  AppNotification,
  CalendarEvent,
  NotificationPriority,
  Transaction,
  UserProfile,
} from "@/types";

const LS_TX = "isimple_demo_transactions";
const LS_EVENTS = "isimple_demo_events";
const LS_NOTIFS = "isimple_demo_notifications";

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
  const { user, isDemoMode } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [pushStatus, setPushStatus] = useState<"idle" | "enabled" | "denied" | "unsupported">("idle");
  const [toastMessage, setToastMessage] = useState<{ title: string; body: string } | null>(null);

  // Kiểm tra trạng thái quyền thông báo trình duyệt
  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPushStatus("unsupported");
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
    if (!user) return;

    if (isDemoMode || !isFirebaseConfigured || !db) {
      const savedTx = localStorage.getItem(LS_TX);
      const savedEvents = localStorage.getItem(LS_EVENTS);
      const savedNotifs = localStorage.getItem(LS_NOTIFS);

      if (savedTx) {
        setTransactions(JSON.parse(savedTx));
      } else {
        const initTx = getInitialDemoTransactions(user.uid);
        localStorage.setItem(LS_TX, JSON.stringify(initTx));
        setTransactions(initTx);
      }

      if (savedEvents) {
        setEvents(JSON.parse(savedEvents));
      } else {
        const initEv: CalendarEvent[] = [
          {
            id: "ev-1",
            userId: user.uid,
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
        const initNotifs = getInitialDemoNotifications(user.uid);
        localStorage.setItem(LS_NOTIFS, JSON.stringify(initNotifs));
        setNotifications(initNotifs);
      }

      setUsersList([
        user,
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

    // Firestore real-time subscriptions
    const txQuery = query(
      collection(db, "transactions"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc")
    );
    const unsubTx = onSnapshot(txQuery, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Transaction));
      setTransactions(list);
    });

    const evQuery = query(
      collection(db, "calendar_events"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc")
    );
    const unsubEv = onSnapshot(evQuery, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CalendarEvent));
      setEvents(list);
    });

    const notifQuery = query(collection(db, "notifications"), orderBy("createdAt", "desc"));
    const unsubNotif = onSnapshot(notifQuery, (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as AppNotification))
        .filter(
          (n) =>
            n.targetUserId === "all" ||
            n.targetUserId === user.uid ||
            n.senderId === user.uid
        );
      setNotifications(list);
    });

    const usersQuery = query(collection(db, "users"));
    const unsubUsers = onSnapshot(usersQuery, (snap) => {
      const list = snap.docs.map((d) => d.data() as UserProfile);
      setUsersList(list);
    });

    return () => {
      unsubTx();
      unsubEv();
      unsubNotif();
      unsubUsers();
    };
  }, [user, isDemoMode]);

  // Lắng nghe Foreground FCM Messages
  useEffect(() => {
    if (isDemoMode || !isFirebaseConfigured) return;
    let unsubMsg: (() => void) | undefined;

    getFirebaseMessaging().then((messaging) => {
      if (!messaging) return;
      unsubMsg = onMessage(messaging, (payload) => {
        const title = payload.notification?.title || "Thông báo mới";
        const body = payload.notification?.body || "";
        setToastMessage({ title, body });
        setTimeout(() => setToastMessage(null), 5000);
      });
    });

    return () => {
      if (unsubMsg) unsubMsg();
    };
  }, [isDemoMode]);

  const addTransaction = useCallback(
    async (data: Omit<Transaction, "id" | "userId" | "createdAt">) => {
      if (!user) return;
      const newTx: Omit<Transaction, "id"> = {
        ...data,
        userId: user.uid,
        createdAt: Date.now(),
      };

      if (isDemoMode || !isFirebaseConfigured || !db) {
        const created: Transaction = { id: `tx-${Date.now()}`, ...newTx };
        setTransactions((prev) => {
          const next = [created, ...prev];
          localStorage.setItem(LS_TX, JSON.stringify(next));
          return next;
        });
        return;
      }

      await addDoc(collection(db, "transactions"), newTx);
    },
    [user, isDemoMode]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      if (isDemoMode || !isFirebaseConfigured || !db) {
        setTransactions((prev) => {
          const next = prev.filter((item) => item.id !== id);
          localStorage.setItem(LS_TX, JSON.stringify(next));
          return next;
        });
        return;
      }
      await deleteDoc(doc(db, "transactions", id));
    },
    [isDemoMode]
  );

  const addCalendarEvent = useCallback(
    async (data: Omit<CalendarEvent, "id" | "userId" | "createdAt">) => {
      if (!user) return;
      const newEv: Omit<CalendarEvent, "id"> = {
        ...data,
        userId: user.uid,
        createdAt: Date.now(),
      };

      if (isDemoMode || !isFirebaseConfigured || !db) {
        const created: CalendarEvent = { id: `ev-${Date.now()}`, ...newEv };
        setEvents((prev) => {
          const next = [created, ...prev];
          localStorage.setItem(LS_EVENTS, JSON.stringify(next));
          return next;
        });
        return;
      }
      await addDoc(collection(db, "calendar_events"), newEv);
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

  const sendNotification = useCallback(
    async (payload: {
      title: string;
      body: string;
      targetUserId: string;
      targetUserName?: string;
      priority: NotificationPriority;
    }) => {
      if (!user) return { ok: false, message: "Chưa đăng nhập" };

      let pushResult = "Đã lưu thông báo In-App";
      let pushSent = false;

      try {
        const res = await fetch("/api/notifications/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: payload.title,
            body: payload.body,
            targetUserId: payload.targetUserId,
          }),
        });
        const json = await res.json();
        if (json.message) pushResult = json.message;
        pushSent = Boolean(json.pushSent);
      } catch {
        pushResult = "Đã lưu In-App (lỗi kết nối API Push)";
      }

      const notifDoc: Omit<AppNotification, "id"> = {
        title: payload.title.trim(),
        body: payload.body.trim(),
        senderId: user.uid,
        senderName: user.displayName,
        targetUserId: payload.targetUserId,
        targetUserName: payload.targetUserName || "Tất cả người dùng",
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

        // Hiển thị thông báo trình duyệt ngay nếu người dùng đã cấp quyền ở chế độ Demo
        if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
          new Notification(payload.title, { body: payload.body });
        }

        setToastMessage({ title: payload.title, body: payload.body });
        setTimeout(() => setToastMessage(null), 4500);
        return { ok: true, message: pushResult };
      }

      await addDoc(collection(db, "notifications"), notifDoc);
      return { ok: true, message: pushResult };
    },
    [user, isDemoMode]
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

  const enableWebPush = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPushStatus("unsupported");
      return { ok: false, message: "Trình duyệt không hỗ trợ Web Push Notification." };
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setPushStatus("denied");
      return { ok: false, message: "Bạn đã từ chối quyền nhận thông báo trên trình duyệt." };
    }

    setPushStatus("enabled");

    if (isDemoMode || !isFirebaseConfigured || !db || !user) {
      return {
        ok: true,
        message: "Đã bật thông báo trình duyệt (Chế độ Demo).",
      };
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
      const messaging = await getFirebaseMessaging();
      if (!messaging) {
        return { ok: false, message: "Thiết bị không hỗ trợ Firebase Messaging." };
      }

      const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
      const token = await getToken(messaging, {
        vapidKey,
        serviceWorkerRegistration: registration,
      });

      if (token) {
        await setDoc(
          doc(db, "users", user.uid),
          { fcmToken: token, updatedAt: Date.now() },
          { merge: true }
        );
        return { ok: true, message: "Đã đăng ký thiết bị nhận Push Notification (FCM)!" };
      }
      return { ok: false, message: "Không lấy được FCM Token. Kiểm tra VAPID Key." };
    } catch (err) {
      console.error("Lỗi đăng ký FCM:", err);
      return { ok: false, message: "Không thể đăng ký FCM Token." };
    }
  }, [user, isDemoMode]);

  const unreadCount = user
    ? notifications.filter(
        (n) =>
          (n.targetUserId === "all" || n.targetUserId === user.uid) &&
          !n.readBy.includes(user.uid)
      ).length
    : 0;

  return {
    transactions,
    events,
    notifications,
    usersList,
    unreadCount,
    pushStatus,
    toastMessage,
    dismissToast: () => setToastMessage(null),
    addTransaction,
    deleteTransaction,
    addCalendarEvent,
    deleteCalendarEvent,
    sendNotification,
    markNotificationRead,
    enableWebPush,
  };
}
