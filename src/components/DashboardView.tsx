"use client";

import React from "react";
import { getLunarDateInfo, getWeekdayNameVi } from "@/lib/lunar";
import { formatShortVND, formatTimeAgo, formatVND, toISODateString } from "@/lib/format";
import { AppNotification, CalendarEvent, Transaction } from "@/types";
import { AppTab } from "@/components/AppShell";

interface DashboardViewProps {
  transactions: Transaction[];
  events: CalendarEvent[];
  notifications: AppNotification[];
  onNavigate: (tab: AppTab) => void;
}

export default function DashboardView({
  transactions,
  events,
  notifications,
  onNavigate,
}: DashboardViewProps) {
  const today = new Date();
  const todayISO = toISODateString(today);
  const currentMonthPrefix = todayISO.slice(0, 7);
  const lunar = getLunarDateInfo(today.getDate(), today.getMonth() + 1, today.getFullYear());

  const monthlyTx = transactions.filter((t) => t.date.startsWith(currentMonthPrefix));
  const totalIncome = monthlyTx
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = monthlyTx
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);
  const balance = totalIncome - totalExpense;

  const todayTx = transactions.filter((t) => t.date === todayISO);
  const todayEvents = events.filter((e) => e.date === todayISO);
  const recentNotifs = notifications.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Header chào mừng */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Tổng quan hôm nay</h2>
          <p className="text-sm text-slate-500">
            {getWeekdayNameVi(today)}, ngày {today.getDate()} tháng {today.getMonth() + 1} năm{" "}
            {today.getFullYear()}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate("expenses")}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            <i className="fi fi-rr-plus text-sm" />
            <span>Ghi thu chi</span>
          </button>
          <button
            onClick={() => onNavigate("notifications")}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors"
          >
            <i className="fi fi-rr-paper-plane text-sm text-brand-600" />
            <span className="hidden sm:inline">Bắn thông báo</span>
          </button>
        </div>
      </div>

      {/* Grid chính: Lịch Âm Dương & Thống kê Thu Chi */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Card Lịch Âm Dương hôm nay */}
        <div
          onClick={() => onNavigate("calendar")}
          className="cursor-pointer group bg-gradient-to-br from-rose-600 via-red-600 to-orange-500 text-white rounded-3xl p-6 shadow-soft relative overflow-hidden"
        >
          <div className="absolute -right-6 -top-6 w-32 h-32 rounded-full bg-white/10" />
          <div className="flex items-center justify-between mb-4">
            <span className="px-3 py-1 rounded-full bg-white/20 text-xs font-semibold backdrop-blur-sm">
              Lịch Âm hôm nay
            </span>
            <i className="fi fi-rr-calendar text-xl opacity-80 group-hover:scale-110 transition-transform" />
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-5xl font-extrabold tracking-tight">{lunar.lunarDay}</span>
            <div>
              <p className="text-lg font-semibold">
                Tháng {lunar.lunarMonth}
                {lunar.isLeap ? " (Nhuận)" : ""}
              </p>
              <p className="text-xs text-white/85">Năm {lunar.canChiYear}</p>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-white/20 space-y-1.5 text-xs text-white/90">
            <div className="flex items-center justify-between">
              <span>Ngày {lunar.canChiDay}</span>
              <span className="px-2 py-0.5 rounded-md bg-white/20 font-medium">
                {lunar.isHoangDaoDay ? "Hoàng Đạo" : "Ngày thường"}
              </span>
            </div>
            <p className="truncate text-white/80">
              Giờ tốt: {lunar.gioHoangDao.slice(0, 3).join(", ")}
            </p>
            {(lunar.lunarHoliday || lunar.solarHoliday) && (
              <p className="font-semibold text-amber-200 flex items-center gap-1.5 pt-1">
                <i className="fi fi-sr-star text-xs" />
                <span>{lunar.lunarHoliday || lunar.solarHoliday}</span>
              </p>
            )}
          </div>
        </div>

        {/* 2 cột Tài chính tháng này */}
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Số dư tháng
              </span>
              <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
                <i className="fi fi-sr-wallet text-base" />
              </div>
            </div>
            <div className="mt-4">
              <p
                className={`text-2xl font-bold ${
                  balance >= 0 ? "text-slate-900" : "text-lunar-600"
                }`}
              >
                {formatVND(balance)}
              </p>
              <p className="text-xs text-slate-400 mt-1">Tháng {today.getMonth() + 1}/{today.getFullYear()}</p>
            </div>
          </div>

          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Tổng Thu
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <i className="fi fi-rr-arrow-trend-up text-base" />
              </div>
            </div>
            <div className="mt-4">
              <p className="text-2xl font-bold text-emerald-600">+{formatShortVND(totalIncome)}</p>
              <p className="text-xs text-slate-400 mt-1">{formatVND(totalIncome)}</p>
            </div>
          </div>

          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Tổng Chi
              </span>
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <i className="fi fi-rr-arrow-trend-down text-base" />
              </div>
            </div>
            <div className="mt-4">
              <p className="text-2xl font-bold text-rose-600">-{formatShortVND(totalExpense)}</p>
              <p className="text-xs text-slate-400 mt-1">{formatVND(totalExpense)}</p>
            </div>
          </div>

          {/* Giao dịch hôm nay & Sự kiện */}
          <div className="sm:col-span-3 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                <i className="fi fi-rr-receipt text-brand-600" />
                <span>Hoạt động hôm nay ({todayTx.length} giao dịch · {todayEvents.length} sự kiện)</span>
              </h3>
              <button
                onClick={() => onNavigate("expenses")}
                className="text-xs font-semibold text-brand-600 hover:underline"
              >
                Xem tất cả
              </button>
            </div>

            {todayTx.length === 0 && todayEvents.length === 0 ? (
              <p className="text-sm text-slate-400 py-3">Hôm nay chưa có giao dịch hay sự kiện nào.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {todayTx.slice(0, 3).map((tx) => (
                  <div key={tx.id} className="py-2.5 flex items-center justify-between text-sm">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs ${
                          tx.type === "income"
                            ? "bg-emerald-50 text-emerald-600"
                            : "bg-rose-50 text-rose-600"
                        }`}
                      >
                        <i
                          className={`fi ${
                            tx.type === "income" ? "fi-rr-plus" : "fi-rr-minus"
                          }`}
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 truncate">{tx.category}</p>
                        {tx.note && <p className="text-xs text-slate-400 truncate">{tx.note}</p>}
                      </div>
                    </div>
                    <span
                      className={`font-semibold shrink-0 ${
                        tx.type === "income" ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {tx.type === "income" ? "+" : "-"}
                      {formatVND(tx.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Thông báo mới nhất */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-soft">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-slate-900 flex items-center gap-2">
            <i className="fi fi-sr-bell text-brand-600" />
            <span>Thông báo gần đây</span>
          </h3>
          <button
            onClick={() => onNavigate("notifications")}
            className="text-xs font-semibold text-brand-600 hover:underline"
          >
            Quản lý thông báo
          </button>
        </div>

        {recentNotifs.length === 0 ? (
          <p className="text-sm text-slate-400">Chưa có thông báo nào.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {recentNotifs.map((n) => (
              <div
                key={n.id}
                onClick={() => onNavigate("notifications")}
                className="cursor-pointer p-4 rounded-2xl bg-slate-50 hover:bg-slate-100/80 border border-slate-100 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-semibold text-brand-600 truncate">
                    {n.senderName}
                  </span>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {formatTimeAgo(n.createdAt)}
                  </span>
                </div>
                <p className="font-semibold text-sm text-slate-900 line-clamp-1">{n.title}</p>
                <p className="text-xs text-slate-600 mt-1 line-clamp-2">{n.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
