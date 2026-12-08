"use client";

import React, { useMemo } from "react";
import { useAuth } from "@/context/AuthContext";
import { convertSolar2Lunar, getWeekdayNameVi } from "@/lib/lunar";
import { formatShortVND, formatVND, toISODateString } from "@/lib/format";
import { CalendarEvent, Transaction, WorkLog } from "@/types";
import { AppTab } from "@/components/AppShell";

interface DashboardViewProps {
  transactions: Transaction[];
  events: CalendarEvent[];
  workLogs: WorkLog[];
  onNavigate: (tab: AppTab) => void;
}

export default function DashboardView({
  transactions,
  events,
  workLogs,
  onNavigate,
}: DashboardViewProps) {
  const { user } = useAuth();
  const today = new Date();
  const todayISO = toISODateString(today);

  const [lunarDay, lunarMonth, , isLeap] = convertSolar2Lunar(
    today.getDate(),
    today.getMonth() + 1,
    today.getFullYear()
  );

  // Dữ liệu biểu đồ tăng trưởng Thu / Chi 7 ngày gần nhất
  const chartData = useMemo(() => {
    const days: { iso: string; label: string; income: number; expense: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const iso = toISODateString(d);
      const label = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}`;
      const dayTx = transactions.filter((t) => t.date === iso);
      const income = dayTx
        .filter((t) => t.type === "income")
        .reduce((s, t) => s + t.amount, 0);
      const expense = dayTx
        .filter((t) => t.type === "expense")
        .reduce((s, t) => s + t.amount, 0);
      days.push({ iso, label, income, expense });
    }
    const maxVal = Math.max(
      100000,
      ...days.map((d) => Math.max(d.income, d.expense))
    );
    const totalIncome7d = days.reduce((s, d) => s + d.income, 0);
    const totalExpense7d = days.reduce((s, d) => s + d.expense, 0);
    return { days, maxVal, totalIncome7d, totalExpense7d };
  }, [transactions, todayISO]); // eslint-disable-line react-hooks/exhaustive-deps

  const todayEvents = events.filter((e) => e.date === todayISO);
  const upcomingEvents = events
    .filter((e) => e.date > todayISO)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);

  // Dữ liệu biểu đồ OT tháng hiện tại
  const otChart = useMemo(() => {
    const year = today.getFullYear();
    const month = today.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
    const logMap: Record<string, WorkLog> = {};
    workLogs.forEach((w) => {
      logMap[w.date] = w;
    });

    const days: {
      day: number;
      date: string;
      isDayOff: boolean;
      rawHours: number;
      effectiveHours: number;
    }[] = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${monthPrefix}-${String(d).padStart(2, "0")}`;
      const log = logMap[iso];
      const rawHours = log?.otHours || 0;
      const isDayOff = Boolean(log?.isDayOff);
      const effectiveHours = rawHours >= 2 ? rawHours + 0.5 : rawHours;
      days.push({ day: d, date: iso, isDayOff, rawHours, effectiveHours });
    }

    const totalEffectiveOt = days.reduce((s, d) => s + d.effectiveHours, 0);
    const maxHours = Math.max(2, ...days.map((d) => d.effectiveHours));
    return { days, totalEffectiveOt, maxHours, monthNumber: month + 1 };
  }, [workLogs, todayISO]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tính tọa độ SVG cho biểu đồ (viewBox 560 x 190)
  const svgWidth = 560;
  const svgHeight = 190;
  const padTop = 20;
  const padBottom = 30;
  const padLeft = 16;
  const padRight = 16;
  const plotHeight = svgHeight - padTop - padBottom;
  const plotWidth = svgWidth - padLeft - padRight;
  const groupWidth = plotWidth / chartData.days.length;

  const getY = (val: number) =>
    padTop + plotHeight - (val / chartData.maxVal) * plotHeight;

  const incomePoints = chartData.days
    .map((d, idx) => `${padLeft + idx * groupWidth + groupWidth / 2},${getY(d.income)}`)
    .join(" ");

  const expensePoints = chartData.days
    .map((d, idx) => `${padLeft + idx * groupWidth + groupWidth / 2},${getY(d.expense)}`)
    .join(" ");

  return (
    <div className="space-y-5">
      {/* Lịch Âm / Dương (không năm) & Biểu đồ tăng trưởng Thu / Chi */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        {/* Card Lịch Âm / Dương với các khối cách điệu ở nền */}
        <div
          onClick={() => onNavigate("calendar")}
          className="relative overflow-hidden cursor-pointer active:scale-[0.99] transition-transform bg-gradient-to-br from-brand-600 via-brand-700 to-indigo-800 text-white rounded-3xl p-5 sm:p-6 shadow-md flex flex-col justify-between"
        >
          {/* Các khối hình học cách điệu ở nền */}
          <div className="pointer-events-none absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/10 blur-xs" />
          <div className="pointer-events-none absolute -right-3 -top-3 w-24 h-24 rounded-full border border-white/15" />
          <div className="pointer-events-none absolute -left-8 -bottom-10 w-36 h-36 rounded-full bg-indigo-400/20" />
          <div className="pointer-events-none absolute right-6 bottom-3 w-14 h-14 rounded-2xl rotate-12 bg-white/10 border border-white/10" />
          <div className="pointer-events-none absolute left-1/2 top-4 w-2.5 h-2.5 rounded-full bg-amber-300/60" />

          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-xs text-xs font-semibold">
                {getWeekdayNameVi(today)}
              </span>
              {user?.familyName && (
                <span className="px-3 py-1 rounded-full bg-amber-300/25 border border-amber-200/40 text-amber-100 text-xs font-semibold flex items-center gap-1.5">
                  <i className="fi fi-rr-home text-[11px]" />
                  <span>{user.familyName}</span>
                </span>
              )}
            </div>
            <i className="fi fi-rr-calendar text-lg opacity-90 shrink-0" />
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-4 mt-5 pt-4 border-t border-white/20">
            <div>
              <p className="text-[11px] uppercase font-semibold text-white/80">Dương lịch</p>
              <p className="text-3xl sm:text-4xl font-extrabold mt-1 tracking-tight">
                {String(today.getDate()).padStart(2, "0")}/
                {String(today.getMonth() + 1).padStart(2, "0")}
              </p>
            </div>

            <div className="border-l border-white/20 pl-4">
              <p className="text-[11px] uppercase font-semibold text-white/80">Âm lịch</p>
              <p className="text-3xl sm:text-4xl font-extrabold mt-1 tracking-tight">
                {String(lunarDay).padStart(2, "0")}/{String(lunarMonth).padStart(2, "0")}
              </p>
              {isLeap && <p className="text-xs text-amber-200 font-semibold mt-0.5">Tháng nhuận</p>}
            </div>
          </div>
        </div>

        {/* Biểu đồ OT tháng hiện tại (đặt trên Biểu đồ Thu / Chi) */}
        <div
          onClick={() => onNavigate("calendar")}
          className="relative overflow-hidden cursor-pointer lg:col-span-2 app-card bg-gradient-to-tr from-emerald-50/45 via-white to-teal-50/45 p-5"
        >
          <div className="pointer-events-none absolute -right-10 -top-10 w-32 h-32 rounded-full bg-emerald-400/15" />
          <div className="pointer-events-none absolute -left-8 -bottom-8 w-24 h-24 rounded-full bg-amber-400/10" />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                Biểu đồ OT (Tháng {otChart.monthNumber})
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold">
                Tổng: {otChart.totalEffectiveOt}h
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="flex items-center gap-1 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                Ngày thường
              </span>
              <span className="flex items-center gap-1 text-amber-700">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                Ngày nghỉ
              </span>
            </div>
          </div>

          <div className="relative z-10 overflow-x-auto pb-1 -mx-1 px-1">
            <div className="flex items-end gap-2 min-w-max pt-3">
              {otChart.days.map((item) => {
                const heightPct =
                  item.rawHours <= 0
                    ? 0
                    : Math.max(14, Math.round((item.effectiveHours / otChart.maxHours) * 100));
                return (
                  <div
                    key={item.date}
                    title={
                      item.rawHours > 0
                        ? `Ngày ${item.day}/${otChart.monthNumber}: ${item.rawHours}h OT`
                        : `Ngày ${item.day}/${otChart.monthNumber}${item.isDayOff ? " (Nghỉ)" : ""}`
                    }
                    className="w-8 sm:w-9 flex flex-col items-center shrink-0"
                  >
                    <span className="text-[10px] font-bold text-slate-700 h-4 flex items-center justify-center whitespace-nowrap">
                      {item.rawHours > 0 ? `${item.rawHours}h` : ""}
                    </span>
                    <div className="w-full h-24 flex items-end justify-center border-b border-slate-200 pb-0.5">
                      {item.rawHours > 0 ? (
                        <div
                          className={`w-5 sm:w-6 rounded-t-xl ${
                            item.isDayOff ? "bg-amber-500" : "bg-emerald-500"
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      ) : (
                        <div
                          className={`w-4 h-1 rounded-full ${
                            item.isDayOff ? "bg-amber-300" : "bg-slate-200"
                          }`}
                        />
                      )}
                    </div>
                    <span
                      className={`mt-1 text-[11px] font-semibold ${
                        item.isDayOff
                          ? "text-amber-700 font-bold"
                          : item.rawHours > 0
                          ? "text-emerald-700 font-bold"
                          : "text-slate-400"
                      }`}
                    >
                      {String(item.day).padStart(2, "0")}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Biểu đồ tăng trưởng Thu / Chi 7 ngày gần nhất */}
      <div
        onClick={() => onNavigate("expenses")}
        className="relative overflow-hidden cursor-pointer app-card bg-gradient-to-br from-white via-white to-emerald-50/50 p-5"
      >
        <div className="pointer-events-none absolute -left-10 -top-10 w-36 h-36 rounded-full bg-teal-400/15" />
        <div className="pointer-events-none absolute right-12 -bottom-10 w-32 h-32 rounded-full bg-rose-400/10" />
        <div className="pointer-events-none absolute right-5 top-4 w-8 h-8 rounded-xl rotate-45 border border-emerald-300/40 bg-emerald-200/20" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">
              Biểu đồ Thu / Chi (7 ngày)
            </h3>
            {user?.familyName && (
              <span className="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[11px] font-semibold">
                {user.familyName}
              </span>
            )}
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-emerald-700">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Thu: +{formatShortVND(chartData.totalIncome7d)}
            </span>
            <span className="flex items-center gap-1.5 text-rose-700">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              Chi: -{formatShortVND(chartData.totalExpense7d)}
            </span>
          </div>
        </div>

        <div className="w-full overflow-hidden">
          <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-44 sm:h-48">
            {/* Đường lưới ngang */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = padTop + plotHeight * ratio;
              return (
                <line
                  key={ratio}
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
              );
            })}

            {/* Cột Thu / Chi từng ngày */}
            {chartData.days.map((d, idx) => {
              const centerX = padLeft + idx * groupWidth + groupWidth / 2;
              const barW = 14;
              const incomeH = (d.income / chartData.maxVal) * plotHeight;
              const expenseH = (d.expense / chartData.maxVal) * plotHeight;
              return (
                <g key={d.iso}>
                  {/* Cột Thu */}
                  <rect
                    x={centerX - barW - 2}
                    y={padTop + plotHeight - incomeH}
                    width={barW}
                    height={Math.max(incomeH, d.income > 0 ? 4 : 0)}
                    rx={4}
                    fill="#10b981"
                    opacity={0.85}
                  >
                    <title>Thu {d.label}: {formatVND(d.income)}</title>
                  </rect>
                  {/* Cột Chi */}
                  <rect
                    x={centerX + 2}
                    y={padTop + plotHeight - expenseH}
                    width={barW}
                    height={Math.max(expenseH, d.expense > 0 ? 4 : 0)}
                    rx={4}
                    fill="#f43f5e"
                    opacity={0.85}
                  >
                    <title>Chi {d.label}: {formatVND(d.expense)}</title>
                  </rect>
                  {/* Nhãn ngày */}
                  <text
                    x={centerX}
                    y={svgHeight - 8}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    fill="#64748b"
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}

            {/* Đường xu hướng tăng trưởng Thu & Chi */}
            <polyline
              fill="none"
              stroke="#059669"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={incomePoints}
            />
            <polyline
              fill="none"
              stroke="#e11d48"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={expensePoints}
            />

            {/* Điểm nút trên đường xu hướng */}
            {chartData.days.map((d, idx) => {
              const cx = padLeft + idx * groupWidth + groupWidth / 2;
              return (
                <g key={`dots-${d.iso}`}>
                  <circle cx={cx} cy={getY(d.income)} r="3.5" fill="#059669" stroke="#fff" strokeWidth="1.5" />
                  <circle cx={cx} cy={getY(d.expense)} r="3.5" fill="#e11d48" stroke="#fff" strokeWidth="1.5" />
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Sự kiện hôm nay & Sự kiện sắp tới (không có nút action) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <div className="relative overflow-hidden app-card bg-gradient-to-tr from-sky-50/60 via-white to-indigo-50/50 p-5">
          <div className="pointer-events-none absolute -left-8 -bottom-8 w-32 h-32 rounded-full bg-sky-400/15" />
          <div className="pointer-events-none absolute right-4 top-3 w-12 h-12 rounded-2xl rotate-12 bg-indigo-400/10 border border-indigo-200/40" />
          <div className="pointer-events-none absolute right-20 bottom-4 w-3 h-3 rounded-full bg-brand-400/30" />
          <h3 className="relative z-10 font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2 mb-3">
            <i className="fi fi-sr-calendar-day text-brand-600" />
            <span>Sự kiện hôm nay ({todayEvents.length})</span>
          </h3>

          {todayEvents.length === 0 ? (
            <p className="relative z-10 text-sm text-slate-400 py-2">Không có sự kiện nào hôm nay.</p>
          ) : (
            <div className="relative z-10 space-y-2.5">
              {todayEvents.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => onNavigate("calendar")}
                  className="cursor-pointer p-3.5 rounded-2xl bg-white/85 backdrop-blur-xs border border-brand-200/70 shadow-xs"
                >
                  <p className="font-bold text-sm text-slate-900">{ev.title}</p>
                  {ev.note && <p className="text-xs text-slate-600 mt-0.5">{ev.note}</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="relative overflow-hidden app-card bg-gradient-to-bl from-amber-50/60 via-white to-rose-50/45 p-5">
          <div className="pointer-events-none absolute -right-8 -bottom-10 w-36 h-36 rounded-full bg-orange-400/15" />
          <div className="pointer-events-none absolute left-1/2 -top-6 w-16 h-16 rounded-full border-2 border-amber-300/35" />
          <div className="pointer-events-none absolute left-5 bottom-3 w-9 h-9 rounded-xl -rotate-12 bg-rose-300/15" />
          <h3 className="relative z-10 font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2 mb-3">
            <i className="fi fi-rr-calendar-clock text-amber-600" />
            <span>Sự kiện sắp tới ({upcomingEvents.length})</span>
          </h3>

          {upcomingEvents.length === 0 ? (
            <p className="relative z-10 text-sm text-slate-400 py-2">Chưa có sự kiện sắp tới.</p>
          ) : (
            <div className="relative z-10 space-y-2.5">
              {upcomingEvents.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => onNavigate("calendar")}
                  className="cursor-pointer p-3.5 rounded-2xl bg-white/85 backdrop-blur-xs border border-amber-200/70 shadow-xs flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-900 truncate">{ev.title}</p>
                    {ev.note && <p className="text-xs text-slate-500 truncate mt-0.5">{ev.note}</p>}
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold shrink-0">
                    {ev.date.split("-").reverse().join("/")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
