"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { FirecrackerClusterIcon } from "./TetIcons";
import { convertSolar2Lunar, doesEventOccurOnDate, getWeekdayNameVi } from "@/lib/lunar";
import { calculateSavingsInterest, formatVND, toISODateString } from "@/lib/format";
import { CalendarEvent, SavingsAccount, Transaction, WorkLog } from "@/types";
import { AppTab } from "@/components/AppShell";
import LoadingState from "@/components/LoadingState";
import MaskedAmount from "@/components/MaskedAmount";
import Modal from "@/components/Modal";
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
  const { theme } = useTheme();
  const calendarCardGradient =
    theme === "christmas"
      ? "from-emerald-700 via-emerald-800 to-red-800"
      : theme === "tet"
        ? "from-red-600 via-red-700 to-amber-700"
        : "from-brand-600 via-brand-700 to-indigo-800";
  const chartColors =
    theme === "christmas"
      ? {
          income: "#15803d",
          incomeGrad: "#16a34a",
          incomeBadge: "bg-emerald-50/90 text-emerald-800 border-emerald-300/90",
          expense: "#b91c1c",
          expenseGrad: "#dc2626",
          expenseBadge: "bg-red-50/90 text-red-700 border-red-300/90",
          net: "#d97706",
          netBadge: "bg-amber-50/90 text-amber-800 border-amber-300/90",
          accent: "#15803d",
        }
      : theme === "tet"
        ? {
            income: "#d97706",
            incomeGrad: "#f59e0b",
            incomeBadge: "bg-amber-50/90 text-amber-800 border-amber-300/90",
            expense: "#dc2626",
            expenseGrad: "#ef4444",
            expenseBadge: "bg-red-50/90 text-red-700 border-red-300/90",
            net: "#059669",
            netBadge: "bg-emerald-50/90 text-emerald-700 border-emerald-300/90",
            accent: "#dc2626",
          }
        : {
            income: "#059669",
            incomeGrad: "#10b981",
            incomeBadge: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
            expense: "#e11d48",
            expenseGrad: "#f43f5e",
            expenseBadge: "bg-rose-50 text-rose-700 border-rose-200/80",
            net: "#2563eb",
            netBadge: "bg-blue-50 text-blue-700 border-blue-200/80",
            accent: "#4f46e5",
          };
  const today = new Date();
  const todayISO = toISODateString(today);
  const [txChartMode, setTxChartMode] = useState<"all" | "month">("all");
  const [selectedMonth, setSelectedMonth] = useState<{ year: number; month: number }>(() => ({
    year: today.getFullYear(),
    month: today.getMonth(),
  }));
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(() => today.getFullYear());
  const [selectedTxDayISO, setSelectedTxDayISO] = useState<string | null>(null);
  const [showTotalInterest, setShowTotalInterest] = useState(false);
  const otScrollRef = useRef<HTMLDivElement | null>(null);
  const todayOtBarRef = useRef<HTMLDivElement | null>(null);
  const txChartScrollRef = useRef<HTMLDivElement | null>(null);
  const txChartOuterRef = useRef<HTMLDivElement | null>(null);
  const txTooltipRef = useRef<HTMLDivElement | null>(null);
  const [txTooltipLeft, setTxTooltipLeft] = useState<number>(4);
  const [txContainerWidth, setTxContainerWidth] = useState<number>(560);
  const [txChartMeasured, setTxChartMeasured] = useState<boolean>(false);

  useEffect(() => {
    const el = txChartOuterRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setTxContainerWidth(Math.round(el.clientWidth));
        setTxChartMeasured(true);
      }
    };
    updateWidth();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  const [lunarDay, lunarMonth, , isLeap] = convertSolar2Lunar(
    today.getDate(),
    today.getMonth() + 1,
    today.getFullYear()
  );

  const selectedMonthPrefix = `${selectedMonth.year}-${String(selectedMonth.month + 1).padStart(2, "0")}`;

  // Dữ liệu biểu đồ đường Thu / Chi:
  // - Chế độ "all": 7 ngày gần nhất
  // - Chế độ "month": toàn bộ các ngày của tháng đã chọn
  const chartData = useMemo(() => {
    const days: { date: string; label: string; income: number; expense: number; net: number }[] = [];
    if (txChartMode === "month") {
      const daysInMonth = new Date(selectedMonth.year, selectedMonth.month + 1, 0).getDate();
      let runningIncome = 0;
      let runningExpense = 0;
      for (let day = 1; day <= daysInMonth; day++) {
        const iso = `${selectedMonthPrefix}-${String(day).padStart(2, "0")}`;
        const label = String(day).padStart(2, "0");
        const dayTx = transactions.filter((t) => t.date === iso);
        const dayIncome = dayTx
          .filter((t) => t.type === "income")
          .reduce((s, t) => s + t.amount, 0);
        const dayExpense = dayTx
          .filter((t) => t.type === "expense")
          .reduce((s, t) => s + t.amount, 0);
        runningIncome += dayIncome;
        runningExpense += dayExpense;
        days.push({
          date: iso,
          label,
          income: runningIncome,
          expense: runningExpense,
          net: runningIncome - runningExpense,
        });
      }
    } else {
      const startDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 9);
      const startISO = toISODateString(startDate);
      let runningIncome = 0;
      let runningExpense = 0;
      for (const t of transactions) {
        if (t.date < startISO) {
          if (t.type === "income") runningIncome += t.amount;
          else runningExpense += t.amount;
        }
      }
      for (let i = 9; i >= 0; i--) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
        const iso = toISODateString(d);
        const label = String(d.getDate()).padStart(2, "0");
        const dayTx = transactions.filter((t) => t.date === iso);
        const dayIncome = dayTx
          .filter((t) => t.type === "income")
          .reduce((s, t) => s + t.amount, 0);
        const dayExpense = dayTx
          .filter((t) => t.type === "expense")
          .reduce((s, t) => s + t.amount, 0);
        runningIncome += dayIncome;
        runningExpense += dayExpense;
        days.push({
          date: iso,
          label,
          income: runningIncome,
          expense: runningExpense,
          net: runningIncome - runningExpense,
        });
      }
    }
    const maxVal = Math.max(
      100000,
      ...days.map((d) => Math.max(d.income, d.expense, d.net))
    );
    const minVal = Math.min(0, ...days.map((d) => d.net));
    return { days, maxVal, minVal };
  }, [transactions, todayISO, txChartMode, selectedMonth.year, selectedMonth.month, selectedMonthPrefix]); // eslint-disable-line react-hooks/exhaustive-deps

  const todayEvents = useMemo(
    () =>
      events.filter((e) =>
        doesEventOccurOnDate(e, todayISO, { lunarDay, lunarMonth, isLeap })
      ),
    [events, todayISO, lunarDay, lunarMonth, isLeap]
  );

  const upcomingEvents = useMemo(() => {
    const list: { event: CalendarEvent; occurrenceDate: string; daysLeft: number }[] = [];
    for (let i = 1; i <= 7; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const iso = toISODateString(d);
      const [ld, lm, , leap] = convertSolar2Lunar(
        d.getDate(),
        d.getMonth() + 1,
        d.getFullYear()
      );
      for (const ev of events) {
        if (doesEventOccurOnDate(ev, iso, { lunarDay: ld, lunarMonth: lm, isLeap: leap })) {
          list.push({ event: ev, occurrenceDate: iso, daysLeft: i });
        }
      }
    }
    return list;
  }, [events, todayISO]); // eslint-disable-line react-hooks/exhaustive-deps

  // const txSummary = useMemo(() => {
  //   let income = 0;
  //   let expense = 0;
  //   const source =
  //     txChartMode === "month"
  //       ? transactions.filter((t) => t.date.startsWith(selectedMonthPrefix))
  //       : transactions;
  //   for (const t of source) {
  //     if (t.type === "income") income += t.amount;
  //     else expense += t.amount;
  //   }
  //   return { income, expense, balance: income - expense };
  // }, [transactions, txChartMode, selectedMonthPrefix]);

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

  // Tính tọa độ SVG cho biểu đồ đường
  const isMonthChart = txChartMode === "month";
  const svgHeight = 175;
  const padTop = 18;
  const padBottom = 24;
  const padLeft = 18;
  const padRight = 18;
  const minAllWidth = padLeft + padRight + Math.max(1, chartData.days.length - 1) * 48;
  const svgWidth = isMonthChart
    ? padLeft + padRight + Math.max(1, chartData.days.length - 1) * 36
    : Math.max(minAllWidth, txContainerWidth);
  const plotHeight = svgHeight - padTop - padBottom;
  const plotWidth = svgWidth - padLeft - padRight;
  const baseLineY = padTop + plotHeight;
  const stepX = chartData.days.length > 1 ? plotWidth / (chartData.days.length - 1) : plotWidth;

  const valueRange = Math.max(1, chartData.maxVal - chartData.minVal);
  const getX = (idx: number) => padLeft + idx * stepX;
  const getY = (val: number) =>
    padTop + plotHeight - ((val - chartData.minVal) / valueRange) * plotHeight;
  const zeroLineY = getY(0);

  const formatCompactVND = (val: number): string => {
    const abs = Math.abs(val);
    const sign = val < 0 ? "-" : "";
    if (abs >= 1_000_000_000) {
      return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}tỷ`;
    }
    if (abs >= 1_000_000) {
      return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}tr`;
    }
    if (abs >= 1_000) {
      return `${sign}${Math.round(abs / 1_000)}k`;
    }
    return `${sign}${Math.round(abs)}`;
  };

  // 3 mốc giá trị trên trục tung bên trái tương ứng 3 đường biểu đồ (Thu / Chi / Chênh lệch)
  const yAxisMarkers = (() => {
    const last = chartData.days[chartData.days.length - 1];
    if (!last) return [];
    const items = [
      {
        id: "income",
        value: last.income,
        y: getY(last.income),
        classes: chartColors.incomeBadge,
      },
      {
        id: "expense",
        value: last.expense,
        y: getY(last.expense),
        classes: chartColors.expenseBadge,
      },
      {
        id: "net",
        value: last.net,
        y: getY(last.net),
        classes: chartColors.netBadge,
      },
    ].sort((a, b) => a.y - b.y);

    // Chống đè chữ khi 2 giá trị sát hoặc bằng nhau
    const minGap = 15;
    const minY = 9;
    const maxY = baseLineY;
    for (let i = 0; i < items.length; i++) {
      if (items[i].y < minY) items[i].y = minY;
      if (i > 0 && items[i].y - items[i - 1].y < minGap) {
        items[i].y = items[i - 1].y + minGap;
      }
    }
    for (let i = items.length - 1; i >= 0; i--) {
      if (items[i].y > maxY) items[i].y = maxY;
      if (i < items.length - 1 && items[i + 1].y - items[i].y < minGap) {
        items[i].y = Math.max(minY, items[i + 1].y - minGap);
      }
    }
    return items;
  })();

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
  const netPts = chartData.days.map((d, idx) => ({ x: getX(idx), y: getY(d.net) }));

  const incomeLinePath = buildSmoothLinePath(incomePts);
  const incomeAreaPath = buildAreaPath(incomePts);
  const expenseLinePath = buildSmoothLinePath(expensePts);
  const expenseAreaPath = buildAreaPath(expensePts);
  const netLinePath = buildSmoothLinePath(netPts);

  const txChartAnimKey =
    txChartMode === "month"
      ? `month-${selectedMonthPrefix}`
      : "all";

  const selectedTxDayInfo = useMemo(() => {
    if (!selectedTxDayISO) return null;
    const idx = chartData.days.findIndex((d) => d.date === selectedTxDayISO);
    if (idx === -1) return null;
    return { day: chartData.days[idx], idx };
  }, [selectedTxDayISO, chartData.days]);

  useEffect(() => {
    setSelectedTxDayISO(null);
  }, [txChartMode, selectedMonth.year, selectedMonth.month]);

  const updateTxTooltipPosition = () => {
    if (!selectedTxDayInfo || !txChartOuterRef.current) return;
    const outerWidth = txChartOuterRef.current.clientWidth;
    if (outerWidth <= 0) return;
    const tipWidth = txTooltipRef.current?.offsetWidth || 156;
    const cx = getX(selectedTxDayInfo.idx);
    const pointX = cx - (txChartScrollRef.current?.scrollLeft || 0);
    const pad = 4;
    const maxLeft = Math.max(pad, outerWidth - tipWidth - pad);
    const clampedLeft = Math.max(pad, Math.min(maxLeft, pointX - tipWidth / 2));
    setTxTooltipLeft(clampedLeft);
  };

  useEffect(() => {
    if (!selectedTxDayInfo) return;
    const raf = window.requestAnimationFrame(updateTxTooltipPosition);
    window.addEventListener("resize", updateTxTooltipPosition);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateTxTooltipPosition);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTxDayInfo, isMonthChart, svgWidth]);

  // Tự động cuộn biểu đồ Thu / Chi:
  // - Chế độ "all" (10 ngày gần nhất): cuộn tới cuối (ngày hôm nay) nếu tràn ngang
  // - Chế độ "month" tháng hiện tại: cuộn tới ngày hôm nay
  // - Chế độ "month" tháng khác: cuộn tới cuối tháng
  useEffect(() => {
    if (loadingTx) return;
    const rafId = window.requestAnimationFrame(() => {
      const container = txChartScrollRef.current;
      if (!container) return;
      if (txChartMode === "month") {
        const isCurrentMonth =
          selectedMonth.year === today.getFullYear() &&
          selectedMonth.month === today.getMonth();
        if (isCurrentMonth) {
          const todayIdx = Math.max(0, today.getDate() - 1);
          const todayX = padLeft + todayIdx * 36;
          const targetLeft = Math.max(
            0,
            Math.min(
              container.scrollWidth - container.clientWidth,
              todayX - container.clientWidth / 2
            )
          );
          container.scrollTo({ left: targetLeft, behavior: "smooth" });
          return;
        }
      }
      container.scrollTo({
        left: Math.max(0, container.scrollWidth - container.clientWidth),
        behavior: "smooth",
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [loadingTx, txChartMode, selectedMonth.year, selectedMonth.month, todayISO, svgWidth]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Lịch Âm / Dương (không năm) & Biểu đồ tăng trưởng Thu / Chi */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-5">
        {/* Card Lịch Âm / Dương kèm danh sách sự kiện hôm nay & sắp tới */}
        <div
          onClick={() => onNavigate("calendar")}
          className={`relative overflow-hidden cursor-pointer active:scale-[0.99] transition-transform bg-gradient-to-br ${calendarCardGradient} text-white rounded-3xl p-4 sm:p-6 shadow-md flex flex-col justify-between`}
        >
          {/* Các khối hình học cách điệu ở nền */}
          <div className="pointer-events-none absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/10 blur-xs" />
          <div className="pointer-events-none absolute -right-3 -top-3 w-24 h-24 rounded-full border border-white/15" />
          <div className="pointer-events-none absolute -left-8 -bottom-10 w-36 h-36 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute right-6 bottom-3 w-14 h-14 rounded-2xl rotate-12 bg-white/10 border border-white/10" />
          <div className="pointer-events-none absolute left-1/2 top-4 w-2.5 h-2.5 rounded-full bg-amber-300/60" />
          {theme === "christmas" && (
            <span className="pointer-events-none absolute right-2 bottom-1 text-7xl sm:text-8xl leading-none opacity-25 select-none">
              🎄
            </span>
          )}
          {theme === "tet" && (
            <div className="pointer-events-none absolute right-2 bottom-1 flex items-end gap-1 opacity-30 select-none">
              <span className="text-4xl sm:text-5xl leading-none -mb-0.5">🌸</span>
              <FirecrackerClusterIcon className="w-16 h-20 sm:w-20 sm:h-24 shrink-0" />
            </div>
          )}

          <div className="relative z-10">
            <div className="flex items-center justify-between gap-2">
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

            {/* Danh sách Sự kiện hôm nay & trong 7 ngày tới kèm đếm ngược */}
            <div className="mt-4 pt-3 border-t border-white/20">
              {loadingEvents ? (
                <p className="text-xs text-white/75">Đang tải sự kiện...</p>
              ) : todayEvents.length === 0 && upcomingEvents.length === 0 ? (
                <p className="text-xs text-white/70 flex items-center gap-1.5">
                  <i className="fi fi-rr-calendar-check text-xs" />
                  <span>Không có sự kiện nào trong 7 ngày tới.</span>
                </p>
              ) : (
                <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                  {todayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="px-2.5 py-1.5 rounded-xl bg-white/15 backdrop-blur-xs flex items-center gap-2 text-xs"
                    >
                      <span className="px-1.5 py-0.5 rounded-md bg-rose-400/35 ring-1 ring-rose-200/50 text-white text-[10px] font-bold shrink-0">
                        Hôm nay
                      </span>
                      <p className="truncate flex-1">
                        <span className="font-semibold text-white">{ev.title}</span>
                        {ev.note && (
                          <span className="text-white/70 font-normal"> · {ev.note}</span>
                        )}
                      </p>
                      {ev.isLunarRecurring && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-300/25 text-amber-100 text-[9px] font-bold shrink-0">
                          ÂL
                        </span>
                      )}
                      {ev.isSolarRecurring && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-300/25 text-sky-100 text-[9px] font-bold shrink-0">
                          Năm
                        </span>
                      )}
                    </div>
                  ))}
                  {upcomingEvents.map(({ event: ev, occurrenceDate, daysLeft }) => {
                    const countdownLabel =
                      daysLeft === 1 ? "Ngày mai" : `${daysLeft} ngày nữa`;
                    const badgeClass =
                      daysLeft === 1
                        ? "bg-amber-300/35 ring-1 ring-amber-200/50 text-amber-50"
                        : "bg-white/20 text-white";
                    return (
                      <div
                        key={`${ev.id}-${occurrenceDate}`}
                        className="px-2.5 py-1.5 rounded-xl bg-white/10 flex items-center gap-2 text-xs"
                      >
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0 tabular-nums ${badgeClass}`}
                        >
                          {countdownLabel}
                        </span>
                        <p className="truncate flex-1">
                          <span className="font-semibold text-white/95">{ev.title}</span>
                          {ev.note && (
                            <span className="text-white/65 font-normal"> · {ev.note}</span>
                          )}
                        </p>
                        {ev.isLunarRecurring && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-300/25 text-amber-100 text-[9px] font-bold shrink-0">
                            ÂL
                          </span>
                        )}
                        {ev.isSolarRecurring && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-300/25 text-sky-100 text-[9px] font-bold shrink-0">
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

          <div className="relative z-10 grid grid-cols-2 gap-4 mt-4 pt-3.5 border-t border-white/20">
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
          className="lg:col-span-2 relative overflow-hidden app-card bg-gradient-to-br from-white via-white to-emerald-50/50 p-3.5 sm:p-5"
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
              {/* Nút chọn chế độ xem Tất cả / Tháng */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl text-xs font-semibold"
              >
                <button
                  type="button"
                  onClick={() => setTxChartMode("all")}
                  className={`px-2.5 py-1 rounded-lg transition-all ${txChartMode === "all"
                    ? "app-theme-btn shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                    }`}
                >
                  Tất cả
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPickerYear(selectedMonth.year);
                    setShowMonthPicker(true);
                  }}
                  className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 ${txChartMode === "month"
                    ? "app-theme-btn shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                    }`}
                >
                  <i className="fi fi-rr-calendar text-[11px] leading-none" />
                  <span>
                    {txChartMode === "month"
                      ? `T${selectedMonth.month + 1}/${selectedMonth.year}`
                      : "Tháng"}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => onNavigate("expenses")}
                aria-label="Đi đến màn hình Thu Chi"
                title="Xem chi tiết Thu / Chi"
                className="w-8 h-8 rounded-full text-brand-700 hover:bg-brand-50 active:scale-95 flex items-center justify-center shrink-0 transition-all"
              >
                <i className="fi fi-rr-angle-small-right text-lg" />
              </button>
            </div>
          </div>

          {/* Biểu đồ xu hướng Thu / Chi (bấm mốc ngày để xem tooltip chi tiết) */}
          <div ref={txChartOuterRef} className="relative">
            {!loadingTx && txChartMeasured && yAxisMarkers.length > 0 && (
              <div
                className="pointer-events-none select-none absolute left-1 top-0 z-10"
                style={{ height: `${svgHeight}px` }}
              >
                {yAxisMarkers.map((m) => (
                  <span
                    key={m.id}
                    style={{ top: `${m.y}px`, transform: "translateY(-50%)" }}
                    className={`absolute left-0 px-1 py-0.5 rounded text-[9px] sm:text-[10px] font-bold leading-none whitespace-nowrap border backdrop-blur-[2px] shadow-2xs tabular-nums ${m.classes}`}
                  >
                    {formatCompactVND(m.value)}
                  </span>
                ))}
              </div>
            )}
          <div
            ref={txChartScrollRef}
            onScroll={() => {
              if (selectedTxDayInfo) updateTxTooltipPosition();
            }}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedTxDayISO(null);
            }}
            className="w-full overflow-x-auto pb-1.5"
          >
            {loadingTx || !txChartMeasured ? (
              <LoadingState compact variant="chart" label="Đang tải biểu đồ thu chi..." />
            ) : (
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="block max-w-none"
                style={{ width: `${svgWidth}px`, height: `${svgHeight}px` }}
              >
                <defs>
                  <linearGradient id="incomeAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chartColors.incomeGrad} stopOpacity="0.35" />
                    <stop offset="100%" stopColor={chartColors.incomeGrad} stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="expenseAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chartColors.expenseGrad} stopOpacity="0.32" />
                    <stop offset="100%" stopColor={chartColors.expenseGrad} stopOpacity="0" />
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

                {/* Đường mốc 0 khi có ngày chênh lệch âm */}
                {chartData.minVal < 0 && (
                  <line
                    x1={padLeft}
                    y1={zeroLineY}
                    x2={svgWidth - padRight}
                    y2={zeroLineY}
                    stroke="#94a3b8"
                    strokeDasharray="3 3"
                    strokeWidth="1.2"
                  />
                )}

                <g key={txChartAnimKey}>
                  {/* Vùng nền mờ dần từ trên xuống */}
                  <path
                    d={incomeAreaPath}
                    fill="url(#incomeAreaGrad)"
                    className="animate-chart-area"
                  />
                  <path
                    d={expenseAreaPath}
                    fill="url(#expenseAreaGrad)"
                    className="animate-chart-area"
                  />

                  {/* Đường biểu đồ mượt */}
                  <path
                    d={incomeLinePath}
                    pathLength={1}
                    fill="none"
                    stroke={chartColors.income}
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-chart-line"
                  />
                  <path
                    d={expenseLinePath}
                    pathLength={1}
                    fill="none"
                    stroke={chartColors.expense}
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-chart-line"
                    style={{ animationDelay: "120ms" }}
                  />
                  <path
                    d={netLinePath}
                    pathLength={1}
                    fill="none"
                    stroke={chartColors.net}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-chart-line"
                    style={{ animationDelay: "220ms" }}
                  />

                  {/* Điểm dữ liệu & nhãn ngày (chỉ bấm vào điểm tròn để xem chi tiết Thu / Chi) */}
                  {chartData.days.map((d, idx) => {
                    const cx = getX(idx);
                    const yIncome = getY(d.income);
                    const yExpense = getY(d.expense);
                    const yNet = getY(d.net);
                    const isDaySelected = selectedTxDayISO === d.date;
                    const isTodayPoint = d.date === todayISO;
                    const dotDelay = isMonthChart
                      ? `${120 + Math.min(idx, 20) * 24}ms`
                      : `${140 + idx * 65}ms`;
                    const handleToggleDay = (e: React.MouseEvent) => {
                      e.stopPropagation();
                      setSelectedTxDayISO((prev) => (prev === d.date ? null : d.date));
                    };
                    return (
                      <g key={d.date}>
                        {isTodayPoint && (() => {
                          const yTop = Math.min(yIncome, yExpense, yNet);
                          const yBottom = Math.max(yIncome, yExpense, yNet);
                          return (
                            <line
                              x1={cx}
                              y1={yTop}
                              x2={cx}
                              y2={yBottom}
                              stroke={chartColors.accent}
                              strokeWidth="1.8"
                              strokeDasharray="3 2"
                              opacity="0.85"
                            />
                          );
                        })()}

                        {isDaySelected && !isTodayPoint && (
                          <line
                            x1={cx}
                            y1={padTop}
                            x2={cx}
                            y2={baseLineY}
                            stroke={chartColors.accent}
                            strokeDasharray="3 3"
                            strokeWidth="1.5"
                            opacity="0.7"
                          />
                        )}

                        <g onClick={handleToggleDay} className="cursor-pointer">
                          <circle cx={cx} cy={yIncome} r="10" fill="transparent" />
                          <circle
                            cx={cx}
                            cy={yIncome}
                            r={isDaySelected ? "5.2" : "4"}
                            fill={chartColors.income}
                            stroke="#fff"
                            strokeWidth={isDaySelected ? "2" : "1.6"}
                            className="animate-chart-dot"
                            style={{ animationDelay: dotDelay }}
                          />
                        </g>

                        <g onClick={handleToggleDay} className="cursor-pointer">
                          <circle cx={cx} cy={yExpense} r="10" fill="transparent" />
                          <circle
                            cx={cx}
                            cy={yExpense}
                            r={isDaySelected ? "5.2" : "4"}
                            fill={chartColors.expense}
                            stroke="#fff"
                            strokeWidth={isDaySelected ? "2" : "1.6"}
                            className="animate-chart-dot"
                            style={{ animationDelay: dotDelay }}
                          />
                        </g>

                        <g onClick={handleToggleDay} className="cursor-pointer">
                          <circle cx={cx} cy={yNet} r="10" fill="transparent" />
                          <circle
                            cx={cx}
                            cy={yNet}
                            r={isDaySelected ? "5" : "3.6"}
                            fill={chartColors.net}
                            stroke="#fff"
                            strokeWidth={isDaySelected ? "2" : "1.5"}
                            className="animate-chart-dot"
                            style={{ animationDelay: dotDelay }}
                          />
                        </g>

                        <text
                          x={cx}
                          y={svgHeight - 6}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight={isDaySelected || isTodayPoint ? "800" : "600"}
                          fill={isDaySelected || isTodayPoint ? chartColors.accent : "#64748b"}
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

          {!loadingTx && selectedTxDayInfo && (() => {
            const { day } = selectedTxDayInfo;
            const [y, m, dd] = day.date.split("-");
            return (
              <div
                ref={txTooltipRef}
                onClick={(e) => e.stopPropagation()}
                style={{
                  left: `${txTooltipLeft}px`,
                  top: "6px",
                }}
                className="pointer-events-auto absolute z-20 min-w-[146px] max-w-[calc(100%-8px)] rounded-xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-lg px-2.5 py-2 text-[11px] space-y-1 animate-popover"
              >
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
                  <span className="font-bold text-slate-800">
                    {dd}/{m}/{y}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedTxDayISO(null)}
                    aria-label="Đóng chi tiết ngày"
                    className="w-4 h-4 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center"
                  >
                    <i className="fi fi-rr-cross-small text-xs leading-none" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Thu
                  </span>
                  <span className="font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                    {formatVND(day.income)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1 text-rose-700 font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                    Chi
                  </span>
                  <span className="font-bold text-rose-700 tabular-nums whitespace-nowrap">
                    {formatVND(day.expense)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
                  <span className="flex items-center gap-1 text-blue-700 font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                    Chênh lệch
                  </span>
                  <span className="font-bold text-blue-700 tabular-nums whitespace-nowrap">
                    {day.net < 0 ? "-" : ""}
                    {formatVND(Math.abs(day.net))}
                  </span>
                </div>
              </div>
            );
          })()}
          </div>

          {/* 1 Card gộp Tổng thu, Tổng chi & Số dư (tạm ẩn) */}
          {/* {!loadingTx && (
            <div className="relative z-10 overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-50/90 via-sky-50/80 to-rose-50/85 p-3 sm:p-4 mt-3.5 shadow-xs">
              <div className="pointer-events-none absolute -right-5 -top-5 w-20 h-20 rounded-full bg-rose-400/15" />
              <div className="pointer-events-none absolute -left-5 -bottom-5 w-20 h-20 rounded-full bg-emerald-400/15" />
              <div className="pointer-events-none absolute left-1/2 -top-3 w-10 h-10 rounded-xl rotate-12 bg-brand-400/10" />

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/70">
                <div className="pb-2 lg:pb-0 lg:pr-3 flex items-center justify-between gap-2 min-w-0">
                  <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Tổng thu</span>
                  </p>
                  <span className="text-sm sm:text-base font-extrabold text-emerald-800 truncate tabular-nums">
                    {formatVND(txSummary.income)}
                  </span>
                </div>

                <div className="py-2 lg:py-0 lg:px-3 flex items-center justify-between gap-2 min-w-0">
                  <p className="text-xs font-semibold text-rose-800 flex items-center gap-1.5 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span>Tổng chi</span>
                  </p>
                  <span className="text-sm sm:text-base font-extrabold text-rose-800 truncate tabular-nums">
                    {formatVND(txSummary.expense)}
                  </span>
                </div>

                <div className="pt-2 lg:pt-0 lg:pl-3 flex items-center justify-between gap-2 min-w-0">
                  <p className="text-xs font-semibold text-brand-800 flex items-center gap-1.5 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-brand-600" />
                    <span>Số dư</span>
                  </p>
                  <span
                    className={`text-sm sm:text-base font-extrabold truncate tabular-nums ${txSummary.balance >= 0 ? "text-brand-800" : "text-rose-700"
                      }`}
                  >
                    {txSummary.balance >= 0 ? "" : "-"}
                    {formatVND(Math.abs(txSummary.balance))}
                  </span>
                </div>
              </div>
            </div>
          )} */}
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

      {/* Popup chọn tháng xem biểu đồ Thu / Chi */}
      <Modal
        open={showMonthPicker}
        onClose={() => setShowMonthPicker(false)}
        size="sm"
        zIndex={95}
        title="Chọn tháng xem Thu / Chi"
        icon="fi-rr-calendar"
        iconClassName="text-brand-600"
        bodyClassName="space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setPickerYear((y) => y - 1)}
            aria-label="Năm trước"
            className="w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:scale-95 flex items-center justify-center text-slate-700 transition-all"
          >
            <i className="fi fi-rr-angle-left text-sm" />
          </button>
          <span className="text-base font-bold text-slate-900 tabular-nums">
            Năm {pickerYear}
          </span>
          <button
            type="button"
            onClick={() => setPickerYear((y) => y + 1)}
            aria-label="Năm sau"
            className="w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:scale-95 flex items-center justify-center text-slate-700 transition-all"
          >
            <i className="fi fi-rr-angle-right text-sm" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 12 }, (_, m) => {
            const isSelected =
              txChartMode === "month" &&
              pickerYear === selectedMonth.year &&
              m === selectedMonth.month;
            const isCurrentMonth =
              pickerYear === today.getFullYear() && m === today.getMonth();
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setSelectedMonth({ year: pickerYear, month: m });
                  setTxChartMode("month");
                  setShowMonthPicker(false);
                }}
                className={`min-h-[44px] py-2 px-2 rounded-xl border text-xs sm:text-sm font-semibold transition-all active:scale-95 ${isSelected
                  ? "bg-brand-600 text-white border-brand-600 shadow-sm"
                  : isCurrentMonth
                    ? "bg-brand-50 text-brand-700 border-brand-300 hover:bg-brand-100"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
              >
                Tháng {m + 1}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setSelectedMonth({ year: today.getFullYear(), month: today.getMonth() });
            setPickerYear(today.getFullYear());
            setTxChartMode("month");
            setShowMonthPicker(false);
          }}
          className="w-full min-h-[42px] py-2 rounded-xl border border-brand-200 bg-brand-50/70 hover:bg-brand-100/70 text-brand-700 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all"
        >
          <i className="fi fi-rr-calendar-day text-sm" />
          <span>Tháng hiện tại (T{today.getMonth() + 1}/{today.getFullYear()})</span>
        </button>
      </Modal>
    </div>
  );
}
