export type TransactionType = "income" | "expense";

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  category: string;
  note: string;
  date: string; // YYYY-MM-DD
  createdAt: number;
}

export interface CalendarEvent {
  id: string;
  userId: string;
  title: string;
  date: string; // YYYY-MM-DD (solar)
  isLunarRecurring?: boolean;
  lunarDay?: number;
  lunarMonth?: number;
  note?: string;
  createdAt: number;
}

export type NotificationPriority = "normal" | "important" | "urgent";

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  senderId: string;
  senderName: string;
  targetUserId: string; // "all" hoặc uid cụ thể
  targetUserName?: string;
  priority: NotificationPriority;
  readBy: string[];
  createdAt: number;
  pushSent?: boolean;
  pushResult?: string;
}

export type UserRole = "super_admin" | "admin" | "member";

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  fcmToken?: string;
  role?: UserRole;
  updatedAt: number;
}

export interface LunarDateInfo {
  lunarDay: number;
  lunarMonth: number;
  lunarYear: number;
  isLeap: boolean;
  jd: number;
  canChiYear: string;
  canChiMonth: string;
  canChiDay: string;
  gioHoangDao: string[];
  solarHoliday?: string;
  lunarHoliday?: string;
  isHoangDaoDay: boolean;
}
