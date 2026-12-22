export type TransactionType = "income" | "expense";

export interface Transaction {
  id: string;
  userId: string;
  familyId?: string;
  createdByName?: string;
  updatedBy?: string;
  updatedByName?: string;
  updatedAt?: number;
  type: TransactionType;
  amount: number;
  category: string;
  note: string;
  date: string; // YYYY-MM-DD
  fundId?: string;
  fundName?: string;
  createdAt: number;
}

export interface CalendarEvent {
  id: string;
  userId: string;
  familyId?: string;
  createdByName?: string;
  updatedBy?: string;
  updatedByName?: string;
  updatedAt?: number;
  title: string;
  date: string; // YYYY-MM-DD (solar)
  isSolarRecurring?: boolean;
  isLunarRecurring?: boolean;
  lunarDay?: number;
  lunarMonth?: number;
  note?: string;
  createdAt: number;
}

export interface WorkLog {
  id: string;
  userId: string;
  familyId?: string;
  createdByName?: string;
  updatedBy?: string;
  updatedByName?: string;
  date: string; // YYYY-MM-DD
  isDayOff: boolean;
  otHours: number;
  updatedAt: number;
}

export interface SavingsAccount {
  id: string;
  userId: string;
  familyId?: string;
  createdByName?: string;
  name?: string;
  principal: number;
  annualRate: number;
  startDate: string; // YYYY-MM-DD
  createdAt: number;
  updatedAt?: number;
}

export type FundHistoryAction = "create" | "add" | "subtract" | "spend";

export interface FundHistoryItem {
  id: string;
  action: FundHistoryAction;
  amount: number;
  balanceAfter: number;
  note?: string;
  actorName: string;
  createdAt: number;
}

export interface MoneyFund {
  id: string;
  userId: string;
  familyId?: string;
  createdByName?: string;
  updatedBy?: string;
  updatedByName?: string;
  name: string;
  amount: number;
  note?: string;
  order?: number;
  colorIndex?: number;
  history?: FundHistoryItem[];
  createdAt: number;
  updatedAt?: number;
}

export interface Family {
  id: string;
  name: string;
  memberIds: string[];
  createdBy: string;
  createdByName: string;
  createdAt: number;
  updatedAt: number;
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
  familyId?: string;
  priority: NotificationPriority;
  readBy: string[];
  deletedBy?: string[];
  createdAt: number;
  pushSent?: boolean;
  pushResult?: string;
}

export type UserRole = "super_admin" | "admin" | "member";

export type AppTheme = "default" | "christmas" | "tet";

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  fcmToken?: string;
  fcmTokens?: string[];
  role?: UserRole;
  familyId?: string;
  familyName?: string;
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
