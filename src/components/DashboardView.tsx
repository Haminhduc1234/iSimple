"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { convertSolar2Lunar, doesEventOccurOnDate, getWeekdayNameVi } from "@/lib/lunar";
import { calculateSavingsInterest, formatVND, toISODateString } from "@/lib/format";
import { CalendarEvent, SavingsAccount, Transaction, WorkLog } from "@/types";
import { AppTab } from "@/components/AppShell";
import LoadingState from "@/components/LoadingState";
import MaskedAmount from "@/components/MaskedAmount";
import OtStackedBar, { OtChartLegend, formatOtTooltip } from "@/components/OtStackedBar";

interface DashboardViewProps {
  transactions: Transaction[];
  events: CalendarEvent[];
  workLogs: WorkLog[];
  savingsAccounts?: SavingsAccount[];
  loadingTx?: boolean;
  loadingEvents?: boolean;
  loadingWorkLogs?: boolean;
  loadingSavings?: boolean;
  onNavigate: (tab: AppTab) => void;
}

export default function DashboardView({
  transactions,
  events,
  workLogs,
  savingsAccounts = [],
  loadingTx = false,
  loadingEvents = false,
  loadingWorkLogs = false,
  loadingSavings = false,
  onNavigate,
}: DashboardViewProps) {
  const { user } = useAuth();
  const today = new Date();
  const todayISO = toISODateString(today);
  const [txChartFilter, setTxChartFilter] = useState<"both" | "income" | "expense">("both");
  const [showTotalInterest, setShowTotalInterest] = useState(false);
  const otScrollRef = useRef<HTMLDivElement | null>(null);
  const todayOtBarRef = useRef<HTMLDivElement | null>(null);
  const [visibleTxFields, setVisibleTxFields] = useState<
    Record<"income" | "expense" | "balance", boolean>
  >({
    income: false,
    expense: false,
    balance: false,
  });

  const toggleTxField = (field: "income" | "expense" | "balance") => {
    setVisibleTxFields((prev) => ({ ...prev, [field]: !prev[field] }));
  };

  const [lunarDay, lunarMonth, , isLeap] = convertSolar2Lunar(
    today.getDate(),
    today.getMonth() + 1,
    today.getFullYear()
  );

  // Dữ liệu biểu đồ đường Thu / Chi theo 7 ngày gần nhất
  const chartData = useMemo(() => {
    const days: { date: string; label: string; income: number; expense: number }[] = [];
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
      days.push({ date: iso, label, income, expense });
    }
    const maxVal = Math.max(
      100000,
      ...days.map((d) => {
        if (txChartFilter === "income") return d.income;
        if (txChartFilter === "expense") return d.expense;
        return Math.max(d.income, d.expense);
      })
    );
    return { days, maxVal };
  }, [transactions, todayISO, txChartFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const todayEvents = useMemo(
    () =>
      events.filter((e) =>
        doesEventOccurOnDate(e, todayISO, { lunarDay, lunarMonth, isLeap })
      ),
    [events, todayISO, lunarDay, lunarMonth, isLeap]
  );

  const upcomingEvents = useMemo(() => {
    const list: { event: CalendarEvent; occurrenceDate: string }[] = [];
    for (let i = 1; i <= 30 && list.length < 5; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const iso = toISODateString(d);
      const [ld, lm, , leap] = convertSolar2Lunar(
        d.getDate(),
        d.getMonth() + 1,
        d.getFullYear()
      );
      for (const ev of events) {
        if (doesEventOccurOnDate(ev, iso, { lunarDay: ld, lunarMonth: lm, isLeap: leap })) {
          list.push({ event: ev, occurrenceDate: iso });
          if (list.length >= 5) break;
        }
      }
    }
    return list;
  }, [events, todayISO]); // eslint-disable-line react-hooks/exhaustive-deps

  const txSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of transactions) {
      if (t.type === "income") income += t.amount;
      else expense += t.amount;
    }
    return { income, expense, balance: income - expense };
  }, [transactions]);

  const familySavingsAccounts = useMemo(() => {
    if (!user?.familyId) return [];
    return savingsAccounts.filter((item) => item.familyId === user.familyId);
  }, [savingsAccounts, user?.familyId]);

  const savingsSummary = useMemo(() => {
    return familySavingsAccounts.reduce(
      (acc, item) => {
        const calc = calculateSavingsInterest(item.principal, item.annualRate, item.startDate);
        return {
          principal: acc.principal + item.principal,
          dailyInterest: acc.dailyInterest + calc.dailyInterest,
          interest: acc.interest + calc.interest,
          total: acc.total + calc.total,
        };
      },
      { principal: 0, dailyInterest: 0, interest: 0, total: 0 }
    );
  }, [familySavingsAccounts]);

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

  // Tự động cuộn biểu đồ OT đến cột ngày hôm nay
  useEffect(() => {
    if (loadingWorkLogs) return;
    const container = otScrollRef.current;
    const target = todayOtBarRef.current;
    if (!container || !target) return;
    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const targetLeft =
      container.scrollLeft +
      (targetRect.left - containerRect.left) -
      container.clientWidth / 2 +
      targetRect.width / 2;
    container.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
  }, [loadingWorkLogs, todayISO, otChart.days.length]);

  // Tính tọa độ SVG cho biểu đồ đường theo tháng (viewBox 560 x 175)
  const svgWidth = 560;
  const svgHeight = 175;
  const padTop = 18;
  const padBottom = 24;
  const padLeft = 24;
  const padRight = 24;
  const plotHeight = svgHeight - padTop - padBottom;
  const plotWidth = svgWidth - padLeft - padRight;
  const baseLineY = padTop + plotHeight;
  const stepX = chartData.days.length > 1 ? plotWidth / (chartData.days.length - 1) : plotWidth;

  const getX = (idx: number) => padLeft + idx * stepX;
  const getY = (val: number) =>
    padTop + plotHeight - (val / chartData.maxVal) * plotHeight;

  const buildSmoothLinePath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return "";
    if (pts.length === 1) return `M ${pts[0].x},${pts[0].y}`;
    let d = `M ${pts[0].x},${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const midX = (p0.x + p1.x) / 2;
      d += ` C ${midX},${p0.y} ${midX},${p1.y} ${p1.x},${p1.y}`;
    }
    return d;
  };

  const buildAreaPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return "";
    const line = buildSmoothLinePath(pts);
    const last = pts[pts.length - 1];
    const first = pts[0];
    return `${line} L ${last.x},${baseLineY} L ${first.x},${baseLineY} Z`;
  };

  const incomePts = chartData.days.map((d, idx) => ({ x: getX(idx), y: getY(d.income) }));
  const expensePts = chartData.days.map((d, idx) => ({ x: getX(idx), y: getY(d.expense) }));

  const incomeLinePath = buildSmoothLinePath(incomePts);
  const incomeAreaPath = buildAreaPath(incomePts);
  const expenseLinePath = buildSmoothLinePath(expensePts);
  const expenseAreaPath = buildAreaPath(expensePts);

  const showIncome = txChartFilter === "both" || txChartFilter === "income";
  const showExpense = txChartFilter === "both" || txChartFilter === "expense";

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Lịch Âm / Dương (không năm) & Biểu đồ tăng trưởng Thu / Chi */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-5">
        {/* Card Lịch Âm / Dương với các khối cách điệu ở nền */}
        <div
          onClick={() => onNavigate("calendar")}
          className="relative overflow-hidden cursor-pointer active:scale-[0.99] transition-transform bg-gradient-to-br from-brand-600 via-brand-700 to-indigo-800 text-white rounded-3xl p-4 sm:p-6 shadow-md flex flex-col justify-between"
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
                <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-xs text-xs font-semibold flex items-center gap-1.5">
                  <i className="fi fi-rr-home text-[11px]" />
                  <span>{user.familyName}</span>
                </span>
              )}
            </div>
            <span className="w-8 h-8 rounded-full text-white flex items-center justify-center shrink-0">
              <i className="fi fi-rr-angle-small-right text-lg" />
            </span>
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

        {/* Cột phải trên desktop: Biểu đồ đường Thu / Chi theo tháng */}
        <div
          onClick={() => onNavigate("expenses")}
          className="lg:col-span-2 relative overflow-hidden cursor-pointer app-card bg-gradient-to-br from-white via-white to-emerald-50/50 p-3.5 sm:p-5"
        >
          <div className="pointer-events-none absolute -left-10 -top-10 w-36 h-36 rounded-full bg-teal-400/15" />
          <div className="pointer-events-none absolute right-12 -bottom-10 w-32 h-32 rounded-full bg-rose-400/10" />
          <div className="pointer-events-none absolute right-5 top-12 w-8 h-8 rounded-xl rotate-45 border border-emerald-300/40 bg-emerald-200/20" />

          <div className="relative z-10 flex items-center justify-between gap-2 mb-3">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2 shrink-0">
              <i className="fi fi-rr-chart-histogram text-brand-600" />
              <span>Thu / Chi</span>
            </h3>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Nút chọn hiển thị Thu / Chi */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl text-xs font-semibold"
              >
                {(
                  [
                    { id: "both", label: "Tất cả" },
                    { id: "income", label: "Thu" },
                    { id: "expense", label: "Chi" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTxChartFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-lg transition-all ${txChartFilter === opt.id
                      ? opt.id === "income"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : opt.id === "expense"
                          ? "bg-rose-600 text-white shadow-xs"
                          : "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <span className="w-8 h-8 rounded-full text-brand-700 flex items-center justify-center shrink-0">
                <i className="fi fi-rr-angle-small-right text-lg" />
              </span>
            </div>
          </div>

          {/* Biểu đồ xu hướng Thu / Chi (chỉ hiển thị đường tăng trưởng, không hiển thị tiền) */}
          <div className="w-full overflow-hidden">
            {loadingTx ? (
              <LoadingState compact variant="chart" label="Đang tải biểu đồ thu chi..." />
            ) : (
              <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-auto block">
                <defs>
                  <linearGradient id="incomeAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="expenseAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
                  </linearGradient>
                </defs>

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

                <g key={txChartFilter}>
                  {/* Vùng nền mờ dần từ trên xuống */}
                  {showIncome && (
                    <path
                      d={incomeAreaPath}
                      fill="url(#incomeAreaGrad)"
                      className="animate-chart-area"
                    />
                  )}
                  {showExpense && (
                    <path
                      d={expenseAreaPath}
                      fill="url(#expenseAreaGrad)"
                      className="animate-chart-area"
                    />
                  )}

                  {/* Đường biểu đồ mượt */}
                  {showIncome && (
                    <path
                      d={incomeLinePath}
                      pathLength={1}
                      fill="none"
                      stroke="#059669"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="animate-chart-line"
                    />
                  )}
                  {showExpense && (
                    <path
                      d={expenseLinePath}
                      pathLength={1}
                      fill="none"
                      stroke="#e11d48"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="animate-chart-line"
                      style={{ animationDelay: showIncome ? "120ms" : "0ms" }}
                    />
                  )}

                  {/* Điểm dữ liệu & nhãn ngày (7 ngày gần nhất) */}
                  {chartData.days.map((d, idx) => {
                    const cx = getX(idx);
                    const dotDelay = `${140 + idx * 65}ms`;
                    return (
                      <g key={d.date}>
                        {showIncome && (
                          <circle
                            cx={cx}
                            cy={getY(d.income)}
                            r="4.2"
                            fill="#059669"
                            stroke="#fff"
                            strokeWidth="1.8"
                            className="animate-chart-dot"
                            style={{ animationDelay: dotDelay }}
                          />
                        )}

                        {showExpense && (
                          <circle
                            cx={cx}
                            cy={getY(d.expense)}
                            r="4.2"
                            fill="#e11d48"
                            stroke="#fff"
                            strokeWidth="1.8"
                            className="animate-chart-dot"
                            style={{ animationDelay: dotDelay }}
                          />
                        )}

                        <text
                          x={cx}
                          y={svgHeight - 6}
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
                </g>
              </svg>
            )}
          </div>

          {/* 1 Card gộp Tổng thu, Tổng chi & Số dư (ẩn sau nút mắt) */}
          {!loadingTx && (
            <div className="relative z-10 overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-50/90 via-sky-50/80 to-rose-50/85 p-3 sm:p-4 mt-3.5 shadow-xs">
              <div className="pointer-events-none absolute -right-5 -top-5 w-20 h-20 rounded-full bg-rose-400/15" />
              <div className="pointer-events-none absolute -left-5 -bottom-5 w-20 h-20 rounded-full bg-emerald-400/15" />
              <div className="pointer-events-none absolute left-1/2 -top-3 w-10 h-10 rounded-xl rotate-12 bg-brand-400/10" />

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/70">
                {/* Tổng thu */}
                <div className="pb-2 lg:pb-0 lg:pr-3 flex items-center justify-between gap-2 min-w-0">
                  <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Tổng thu</span>
                  </p>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MaskedAmount
                      value={`+${formatVND(txSummary.income)}`}
                      visible={visibleTxFields.income}
                      className="text-sm sm:text-base font-extrabold text-emerald-800"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTxField("income");
                      }}
                      title={visibleTxFields.income ? "Ẩn" : "Xem"}
                      aria-label="Ẩn hoặc hiện tổng thu"
                      className="w-6 h-6 rounded-lg bg-white/80 hover:bg-white text-emerald-700 flex items-center justify-center shrink-0 transition-colors"
                    >
                      <i
                        className={`fi ${visibleTxFields.income ? "fi-rr-eye-crossed" : "fi-rr-eye"
                          } text-xs`}
                      />
                    </button>
                  </div>
                </div>

                {/* Tổng chi */}
                <div className="py-2 lg:py-0 lg:px-3 flex items-center justify-between gap-2 min-w-0">
                  <p className="text-xs font-semibold text-rose-800 flex items-center gap-1.5 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span>Tổng chi</span>
                  </p>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MaskedAmount
                      value={`-${formatVND(txSummary.expense)}`}
                      visible={visibleTxFields.expense}
                      className="text-sm sm:text-base font-extrabold text-rose-800"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTxField("expense");
                      }}
                      title={visibleTxFields.expense ? "Ẩn" : "Xem"}
                      aria-label="Ẩn hoặc hiện tổng chi"
                      className="w-6 h-6 rounded-lg bg-white/80 hover:bg-white text-rose-700 flex items-center justify-center shrink-0 transition-colors"
                    >
                      <i
                        className={`fi ${visibleTxFields.expense ? "fi-rr-eye-crossed" : "fi-rr-eye"
                          } text-xs`}
                      />
                    </button>
                  </div>
                </div>

                {/* Số dư */}
                <div className="pt-2 lg:pt-0 lg:pl-3 flex items-center justify-between gap-2 min-w-0">
                  <p className="text-xs font-semibold text-brand-800 flex items-center gap-1.5 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-brand-600" />
                    <span>Số dư</span>
                  </p>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MaskedAmount
                      value={`${txSummary.balance >= 0 ? "" : "-"}${formatVND(
                        Math.abs(txSummary.balance)
                      )}`}
                      visible={visibleTxFields.balance}
                      className={`text-sm sm:text-base font-extrabold ${txSummary.balance >= 0 ? "text-brand-800" : "text-rose-700"
                        }`}
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTxField("balance");
                      }}
                      title={visibleTxFields.balance ? "Ẩn" : "Xem"}
                      aria-label="Ẩn hoặc hiện số dư"
                      className="w-6 h-6 rounded-lg bg-white/80 hover:bg-white text-brand-700 flex items-center justify-center shrink-0 transition-colors"
                    >
                      <i
                        className={`fi ${visibleTxFields.balance ? "fi-rr-eye-crossed" : "fi-rr-eye"
                          } text-xs`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tổng quan Tiết kiệm: Lãi hôm nay & Tổng lãi các tài khoản thuộc gia đình */}
      {(loadingSavings || familySavingsAccounts.length > 0) && (
        <div
          onClick={() => {
            if (user?.role === "admin" || user?.role === "super_admin") {
              onNavigate("settings");
            }
          }}
          className={`relative overflow-hidden app-card bg-gradient-to-r from-emerald-50/55 via-white to-amber-50/50 p-3.5 sm:p-5 ${user?.role === "admin" || user?.role === "super_admin"
            ? "cursor-pointer active:scale-[0.99] transition-transform"
            : ""
            }`}
        >
          <div className="pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full bg-amber-400/15" />
          <div className="pointer-events-none absolute -left-8 -bottom-8 w-28 h-28 rounded-full bg-emerald-400/15" />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
              <i className="fi fi-rr-coins text-emerald-600" />
              <span>Tiết kiệm</span>
            </h3>
            {(user?.role === "admin" || user?.role === "super_admin") && (
              <span className="w-8 h-8 rounded-full text-emerald-700 flex items-center justify-center shrink-0">
                <i className="fi fi-rr-angle-small-right text-lg" />
              </span>
            )}
          </div>

          {loadingSavings ? (
            <LoadingState compact variant="cards" label="Đang tải tài khoản tiết kiệm..." />
          ) : (
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="relative overflow-hidden p-4 rounded-2xl bg-gradient-to-br from-amber-100/90 via-amber-50 to-orange-100/80 shadow-xs flex items-center justify-between gap-3">
                <div className="pointer-events-none absolute -right-4 -bottom-4 w-20 h-20 rounded-full bg-amber-400/20" />
                <div className="pointer-events-none absolute left-1/2 -top-4 w-10 h-10 rounded-xl rotate-45 bg-orange-400/15" />
                <div className="relative z-10">
                  <p className="text-xs font-semibold text-amber-800">Lãi hôm nay</p>
                  <p className="text-lg sm:text-xl font-extrabold text-amber-900 mt-0.5">
                    +{formatVND(savingsSummary.dailyInterest)}
                  </p>
                </div>
                <div className="relative z-10 w-10 h-10 rounded-2xl bg-white/75 text-amber-700 flex items-center justify-center shrink-0 shadow-xs">
                  <i className="fi fi-rr-calendar-day text-lg" />
                </div>
              </div>

              <div className="relative overflow-hidden p-4 rounded-2xl bg-gradient-to-br from-emerald-100/90 via-emerald-50 to-teal-100/80 shadow-xs flex items-center justify-between gap-3">
                <div className="pointer-events-none absolute -right-5 -top-5 w-20 h-20 rounded-full bg-emerald-400/20" />
                <div className="pointer-events-none absolute left-1/3 -bottom-4 w-12 h-12 rounded-2xl rotate-12 bg-teal-400/15" />
                <div className="relative z-10 min-w-0">
                  <p className="text-xs font-semibold text-emerald-800">Tổng lãi</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <MaskedAmount
                      value={`+${formatVND(savingsSummary.interest)}`}
                      visible={showTotalInterest}
                      className="text-lg sm:text-xl font-extrabold text-emerald-800"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowTotalInterest((prev) => !prev);
                      }}
                      title={showTotalInterest ? "Ẩn" : "Xem"}
                      aria-label="Ẩn hoặc hiện tổng lãi tất cả tài khoản"
                      className="w-7 h-7 rounded-xl bg-white/75 hover:bg-white text-emerald-700 flex items-center justify-center shrink-0 transition-colors"
                    >
                      <i
                        className={`fi ${showTotalInterest ? "fi-rr-eye-crossed" : "fi-rr-eye"
                          } text-xs`}
                      />
                    </button>
                  </div>
                </div>
                <div className="relative z-10 w-10 h-10 rounded-2xl bg-white/75 text-emerald-700 flex items-center justify-center shrink-0 shadow-xs">
                  <i className="fi fi-rr-chart-line-up text-lg" />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Biểu đồ OT tháng hiện tại (đặt dưới Tiết kiệm) */}
      <div
        onClick={() => onNavigate("calendar")}
        className="relative overflow-hidden cursor-pointer app-card bg-gradient-to-tr from-emerald-50/45 via-white to-teal-50/45 p-3.5 sm:p-5"
      >
        <div className="pointer-events-none absolute -right-10 -top-10 w-32 h-32 rounded-full bg-emerald-400/15" />
        <div className="pointer-events-none absolute -left-8 -bottom-8 w-24 h-24 rounded-full bg-amber-400/10" />

        <div className="relative z-10 flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2 truncate">
              <i className="fi fi-rr-clock text-emerald-600 shrink-0" />
              <span className="truncate">OT (Tháng {otChart.monthNumber})</span>
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold shrink-0">
              Tổng: {otChart.totalEffectiveOt}h
            </span>
          </div>
          <span className="w-8 h-8 rounded-full text-emerald-700 flex items-center justify-center shrink-0">
            <i className="fi fi-rr-angle-small-right text-lg" />
          </span>
        </div>

        <OtChartLegend className="relative z-10 justify-end mb-2" />

        <div ref={otScrollRef} className="relative z-10 overflow-x-auto pb-1 -mx-1 px-1">
          {loadingWorkLogs ? (
            <LoadingState compact variant="chart" label="Đang tải dữ liệu OT..." />
          ) : (
            <div className="flex items-end gap-2 min-w-max pt-3">
              {otChart.days.map((item) => {
                const isToday = item.date === todayISO;
                return (
                  <div
                    key={item.date}
                    ref={isToday ? todayOtBarRef : undefined}
                    aria-current={isToday ? "date" : undefined}
                    title={formatOtTooltip(
                      item.day,
                      otChart.monthNumber,
                      item.rawHours,
                      item.effectiveHours,
                      item.isDayOff
                    )}
                    className={`w-8 sm:w-9 flex flex-col items-center shrink-0 rounded-xl py-1 transition-colors ${isToday
                      ? "bg-emerald-50/90 ring-1 ring-emerald-400/70"
                      : ""
                      }`}
                  >
                    <span className="text-[10px] font-bold text-slate-700 h-4 flex items-center justify-center whitespace-nowrap">
                      {item.rawHours > 0 ? `${item.effectiveHours}h` : ""}
                    </span>
                    <OtStackedBar
                      rawHours={item.rawHours}
                      effectiveHours={item.effectiveHours}
                      maxHours={otChart.maxHours}
                      isDayOff={item.isDayOff}
                      heightClass="h-24"
                    />
                    <span
                      className={`mt-1 text-[11px] font-semibold ${isToday
                        ? `px-1.5 py-0.5 rounded-md text-white font-bold ${item.isDayOff ? "bg-amber-500" : "bg-emerald-600"}`
                        : item.isDayOff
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
          )}
        </div>
      </div>

      {/* Sự kiện hôm nay & Sự kiện sắp tới (không có nút action) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-5">
        <div className="relative overflow-hidden app-card bg-gradient-to-tr from-sky-50/60 via-white to-indigo-50/50 p-3.5 sm:p-5">
          <div className="pointer-events-none absolute -left-8 -bottom-8 w-32 h-32 rounded-full bg-sky-400/15" />
          <div className="pointer-events-none absolute right-4 top-3 w-12 h-12 rounded-2xl rotate-12 bg-indigo-400/10 border border-indigo-200/40" />
          <div className="pointer-events-none absolute right-20 bottom-4 w-3 h-3 rounded-full bg-brand-400/30" />
          <h3 className="relative z-10 font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2 mb-3">
            <i className="fi fi-sr-calendar-day text-brand-600" />
            <span>Sự kiện hôm nay ({todayEvents.length})</span>
          </h3>

          {loadingEvents ? (
            <LoadingState compact label="Đang tải sự kiện..." />
          ) : todayEvents.length === 0 ? (
            <p className="relative z-10 text-sm text-slate-400 py-2">Không có sự kiện nào hôm nay.</p>
          ) : (
            <div className="relative z-10 divide-y divide-slate-200/90">
              {todayEvents.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => onNavigate("calendar")}
                  className="cursor-pointer py-2 px-1.5 hover:bg-white/70 rounded-lg transition-colors flex items-center gap-2"
                >
                  <span className="w-6 h-6 rounded-lg bg-brand-100/80 text-brand-600 flex items-center justify-center shrink-0">
                    <i
                      className={`fi ${ev.isLunarRecurring || ev.isSolarRecurring
                          ? "fi-rr-refresh"
                          : "fi-sr-calendar-star"
                        } text-xs`}
                    />
                  </span>
                  <p className="text-xs sm:text-sm text-slate-900 truncate flex-1">
                    <span className="font-semibold">{ev.title}</span>
                    {ev.note && (
                      <span className="text-slate-400 font-normal"> · {ev.note}</span>
                    )}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="relative overflow-hidden app-card bg-gradient-to-bl from-amber-50/60 via-white to-rose-50/45 p-3.5 sm:p-5">
          <div className="pointer-events-none absolute -right-8 -bottom-10 w-36 h-36 rounded-full bg-orange-400/15" />
          <div className="pointer-events-none absolute left-1/2 -top-6 w-16 h-16 rounded-full border-2 border-amber-300/35" />
          <div className="pointer-events-none absolute left-5 bottom-3 w-9 h-9 rounded-xl -rotate-12 bg-rose-300/15" />
          <h3 className="relative z-10 font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2 mb-3">
            <i className="fi fi-rr-calendar-clock text-amber-600" />
            <span>Sự kiện sắp tới ({upcomingEvents.length})</span>
          </h3>

          {loadingEvents ? (
            <LoadingState compact label="Đang tải sự kiện..." />
          ) : upcomingEvents.length === 0 ? (
            <p className="relative z-10 text-sm text-slate-400 py-2">Chưa có sự kiện sắp tới.</p>
          ) : (
            <div className="relative z-10 divide-y divide-slate-200/90">
              {upcomingEvents.map(({ event: ev, occurrenceDate }) => {
                const [, evMonth, evDay] = occurrenceDate.split("-");
                return (
                  <div
                    key={`${ev.id}-${occurrenceDate}`}
                    onClick={() => onNavigate("calendar")}
                    className="cursor-pointer py-2 px-1.5 hover:bg-white/70 rounded-lg transition-colors flex items-center gap-2"
                  >
                    <span className="w-6 h-6 rounded-lg bg-amber-100/80 text-amber-700 flex items-center justify-center shrink-0">
                      <i
                        className={`fi ${ev.isLunarRecurring || ev.isSolarRecurring
                            ? "fi-rr-refresh"
                            : "fi-rr-calendar-clock"
                          } text-xs`}
                      />
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-200/70 text-amber-800 text-[11px] font-bold shrink-0 tabular-nums">
                      {evDay}/{evMonth}
                    </span>
                    <p className="text-xs sm:text-sm text-slate-900 truncate flex-1">
                      <span className="font-semibold">{ev.title}</span>
                      {ev.note && (
                        <span className="text-slate-400 font-normal"> · {ev.note}</span>
                      )}
                    </p>
                    {ev.isLunarRecurring && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                        ÂL
                      </span>
                    )}
                    {ev.isSolarRecurring && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold shrink-0">
                        Năm
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
