"use client";

import { useCallback, useEffect, useState } from "react";
import {
  addDoc,
  arrayRemove,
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
import { deleteToken, getToken, onMessage } from "firebase/messaging";
import { db, getFirebaseMessaging, isFirebaseConfigured } from "@/lib/firebase";
import { formatVND, toISODateString } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";
import {
  AppNotification,
  CalendarEvent,
  NotificationPriority,
  Transaction,
  UserProfile,
  UserRole,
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
  const { user, isDemoMode, getIdToken } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [pushStatus, setPushStatus] = useState<"idle" | "enabled" | "denied" | "unsupported">("idle");
  const [currentFcmToken, setCurrentFcmToken] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ title: string; body: string } | null>(null);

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

    // Firestore real-time subscriptions (không dùng orderBy chung với where để tránh cần Composite Index)
    const txQuery = query(
      collection(db, "transactions"),
      where("userId", "==", user.uid)
    );
    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as Transaction))
          .sort((a, b) => b.createdAt - a.createdAt);
        setTransactions(list);
      },
      (err) => console.error("Lỗi đọc transactions:", err)
    );

    const evQuery = query(
      collection(db, "calendar_events"),
      where("userId", "==", user.uid)
    );
    const unsubEv = onSnapshot(
      evQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as CalendarEvent))
          .sort((a, b) => b.createdAt - a.createdAt);
        setEvents(list);
      },
      (err) => console.error("Lỗi đọc calendar_events:", err)
    );

    const notifQuery = query(
      collection(db, "notifications"),
      where("targetUserId", "in", ["all", user.uid])
    );
    const unsubNotif = onSnapshot(notifQuery, (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as AppNotification))
        .sort((a, b) => b.createdAt - a.createdAt);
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

  const sendNotification = useCallback(
    async (payload: {
      title: string;
      body: string;
      targetUserId: string;
      targetUserName?: string;
      priority: NotificationPriority;
      excludeSelfDevice?: boolean;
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
            excludeToken: payload.excludeSelfDevice ? currentFcmToken || undefined : undefined,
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

        if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
          new Notification(payload.title, { body: payload.body, icon: "/icon-192.png" });
        }

        if (!payload.excludeSelfDevice) {
          setToastMessage({ title: payload.title, body: payload.body });
          setTimeout(() => setToastMessage(null), 4500);
        }
        return { ok: true, message: pushResult };
      }

      await addDoc(collection(db, "notifications"), notifDoc);
      return { ok: true, message: pushResult };
    },
    [user, isDemoMode, currentFcmToken]
  );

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
      } else {
        await addDoc(collection(db, "transactions"), newTx);
      }

      const typeLabel = data.type === "income" ? "Thu mới" : "Chi mới";
      const sign = data.type === "income" ? "+" : "-";
      await sendNotification({
        title: `${typeLabel}: ${sign}${formatVND(data.amount)} (${data.category})`,
        body: `${user.displayName} vừa tạo ${data.type === "income" ? "khoản thu" : "khoản chi"} ${formatVND(data.amount)}${data.note ? ` - ${data.note}` : ""}`,
        targetUserId: "all",
        targetUserName: "Tất cả thiết bị",
        priority: "normal",
        excludeSelfDevice: true,
      });
    },
    [user, isDemoMode, sendNotification]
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
      } else {
        await addDoc(collection(db, "calendar_events"), newEv);
      }

      const displayDate = data.date.split("-").reverse().join("/");
      await sendNotification({
        title: `Sự kiện mới: ${data.title}`,
        body: `${user.displayName} vừa thêm sự kiện ngày ${displayDate}${data.note ? ` - ${data.note}` : ""}`,
        targetUserId: "all",
        targetUserName: "Tất cả thiết bị",
        priority: "important",
        excludeSelfDevice: true,
      });
    },
    [user, isDemoMode, sendNotification]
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

  const showToast = useCallback((title: string, body: string) => {
    setToastMessage({ title, body });
    setTimeout(() => setToastMessage(null), 4500);
  }, []);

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

    if (isDemoMode || !isFirebaseConfigured || !db || !user) {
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
        await setDoc(
          doc(db, "users", user.uid),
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
  }, [user, isDemoMode, showToast]);

  const disableWebPush = useCallback(async () => {
    if (typeof window !== "undefined") {
      localStorage.setItem("isimple_push_disabled", "true");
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

  const callAdminUsersApi = useCallback(
    async (
      method: "POST" | "PATCH" | "DELETE",
      payload: Record<string, unknown>
    ): Promise<{ ok: boolean; message: string }> => {
      try {
        const token = await getIdToken();
        if (!token) return { ok: false, message: "Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại." };

        const res = await fetch("/api/admin/users", {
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

        return { ok: true, message: data.message || "Thao tác thành công." };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Không thể kết nối tới API quản lý người dùng.";
        return { ok: false, message };
      }
    },
    [getIdToken]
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
      user &&
      !isDemoMode &&
      isFirebaseConfigured
    ) {
      enableWebPush(true).catch(() => {});
    }
  }, [pushStatus, currentFcmToken, user, isDemoMode, enableWebPush]);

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
    disableWebPush,
    createManagedUser,
    updateManagedUser,
    deleteManagedUser,
  };
}
