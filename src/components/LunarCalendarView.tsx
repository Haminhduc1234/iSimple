"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { convertSolar2Lunar, doesEventOccurOnDate, getHolidayName, getLunarDateInfo, getWeekdayNameVi } from "@/lib/lunar";
import { formatVND, toISODateString } from "@/lib/format";
import { CalendarEvent, NotificationPriority, WorkLog } from "@/types";
import ActionMenu from "@/components/ActionMenu";
import ConfirmModal from "@/components/ConfirmModal";
import LoadingState from "@/components/LoadingState";
import Modal from "@/components/Modal";
import OtStackedBar, { OtChartLegend, formatOtTooltip } from "@/components/OtStackedBar";
import PowerOutageModal from "@/components/PowerOutageModal";
import SwipeableRow from "@/components/SwipeableRow";

interface LunarCalendarViewProps {
  events: CalendarEvent[];
  workLogs: WorkLog[];
  loadingEvents?: boolean;
  loadingWorkLogs?: boolean;
  openEventId?: string | null;
  openEventDate?: string | null;
  onClearOpenEvent?: () => void;
  onAddEvent: (
    data: Omit<CalendarEvent, "id" | "userId" | "createdAt"> & {
      notificationPriority?: NotificationPriority;
    }
  ) => Promise<void>;
  onUpdateEvent: (
    id: string,
    data: Partial<
      Pick<
        CalendarEvent,
        "title" | "note" | "date" | "isSolarRecurring" | "isLunarRecurring" | "lunarDay" | "lunarMonth"
      >
    >
  ) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onSaveWorkLog: (payload: { date: string; isDayOff: boolean; otHours: number }) => Promise<void>;
  onNotify?: (title: string, body: string, variant?: "info" | "success" | "error") => void;
}

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const OT_SALARY_CACHE_KEY = "isimple_ot_base_salary";

export default function LunarCalendarView({
  events,
  workLogs,
  loadingEvents = false,
  loadingWorkLogs = false,
  openEventId,
  openEventDate,
  onClearOpenEvent,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  onSaveWorkLog,
  onNotify,
}: LunarCalendarViewProps) {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0..11
  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const [showEventModal, setShowEventModal] = useState(false);
  const [showEventFormModal, setShowEventFormModal] = useState(false);

  // Form thêm / sửa sự kiện trong popup
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState("");
  const [eventNote, setEventNote] = useState("");
  const [eventRecurrence, setEventRecurrence] = useState<"none" | "lunar" | "solar">("none");
  const [eventNotifPriority, setEventNotifPriority] = useState<NotificationPriority>("important");
  const [savingEvent, setSavingEvent] = useState(false);
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState<CalendarEvent | null>(null);
  const [openSwipedEventKey, setOpenSwipedEventKey] = useState<string | null>(null);

  // Form chấm công ngày nghỉ & OT trong popup
  const [modalIsDayOff, setModalIsDayOff] = useState(false);
  const [modalOtHours, setModalOtHours] = useState("");
  const [savingWorkLog, setSavingWorkLog] = useState(false);

  // Popup & Input Lương cơ bản (mặc định ẩn dạng ***, chỉ lưu cache trên thiết bị)
  const [showSalaryModal, setShowSalaryModal] = useState(false);
  const [showPowerModal, setShowPowerModal] = useState(false);
  const otScrollRef = useRef<HTMLDivElement | null>(null);
  const todayOtBarRef = useRef<HTMLButtonElement | null>(null);
  const [monthSlideDir, setMonthSlideDir] = useState<"left" | "right" | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipedMonthRef = useRef(false);
  const [showSalary, setShowSalary] = useState(false);
  const [salaryInput, setSalaryInput] = useState("");
  const baseSalary = useMemo(
    () => Number(salaryInput.replace(/\D/g, "")) || 0,
    [salaryInput]
  );

  useEffect(() => {
    try {
      const cached = window.localStorage.getItem(OT_SALARY_CACHE_KEY);
      if (cached) {
        const digits = cached.replace(/\D/g, "");
        if (digits) {
          setSalaryInput(new Intl.NumberFormat("vi-VN").format(Number(digits)));
        }
      }
    } catch {
      // Ignore localStorage read errors
    }
  }, []);

  const workLogsMap = useMemo(() => {
    const map: Record<string, WorkLog> = {};
    workLogs.forEach((w) => {
      map[w.date] = w;
    });
    return map;
  }, [workLogs]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: { date: Date; inCurrentMonth: boolean }[] = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      cells.push({
        date: new Date(viewYear, viewMonth, -i),
        inCurrentMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        date: new Date(viewYear, viewMonth, d),
        inCurrentMonth: true,
      });
    }

    const remaining = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      cells.push({
        date: new Date(viewYear, viewMonth + 1, d),
        inCurrentMonth: false,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const selectedISO = toISODateString(selectedDate);
  const todayISO = toISODateString(today);
  const selectedLunar = getLunarDateInfo(
    selectedDate.getDate(),
    selectedDate.getMonth() + 1,
    selectedDate.getFullYear()
  );
  const selectedDayEvents = events.filter((e) =>
    doesEventOccurOnDate(e, selectedISO, {
      lunarDay: selectedLunar.lunarDay,
      lunarMonth: selectedLunar.lunarMonth,
      isLeap: selectedLunar.isLeap,
    })
  );

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}`;
  const daysInViewMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const monthEvents = useMemo(() => {
    const list: { event: CalendarEvent; occurrenceDate: string }[] = [];
    for (let d = 1; d <= daysInViewMonth; d++) {
      const iso = `${monthPrefix}-${String(d).padStart(2, "0")}`;
      const [ld, lm, , isLeap] = convertSolar2Lunar(d, viewMonth + 1, viewYear);
      for (const ev of events) {
        if (doesEventOccurOnDate(ev, iso, { lunarDay: ld, lunarMonth: lm, isLeap })) {
          list.push({ event: ev, occurrenceDate: iso });
        }
      }
    }
    return list;
  }, [events, monthPrefix, daysInViewMonth, viewMonth, viewYear]);

  // Tính toán OT & Lương tháng đang xem
  const otStats = useMemo(() => {
    const monthLogs = workLogs.filter((w) => w.date.startsWith(monthPrefix));
    const dayOffCount = monthLogs.filter((w) => w.isDayOff).length;
    const actualWorkDays = Math.max(1, daysInViewMonth - dayOffCount);
    const hourlyRate = baseSalary > 0 ? baseSalary / actualWorkDays / 8 : 0;

    const allMonthDays: {
      day: number;
      date: string;
      isDayOff: boolean;
      rawHours: number;
      effectiveHours: number;
      pay: number;
    }[] = [];

    for (let d = 1; d <= daysInViewMonth; d++) {
      const iso = `${monthPrefix}-${String(d).padStart(2, "0")}`;
      const log = workLogsMap[iso];
      const rawHours = log?.otHours || 0;
      const isDayOff = Boolean(log?.isDayOff);
      const effectiveHours = rawHours >= 2 ? rawHours + 0.5 : rawHours;
      const multiplier = isDayOff ? 2 : 1.5;
      const pay = effectiveHours * hourlyRate * multiplier;

      allMonthDays.push({
        day: d,
        date: iso,
        isDayOff,
        rawHours,
        effectiveHours,
        pay,
      });
    }

    const totalRawOtHours = allMonthDays.reduce((s, i) => s + i.rawHours, 0);
    const totalEffectiveOtHours = allMonthDays.reduce((s, i) => s + i.effectiveHours, 0);
    const totalOtPay = allMonthDays.reduce((s, i) => s + i.pay, 0);
    const otDays = allMonthDays.filter((i) => i.rawHours > 0);
    const maxPay = Math.max(100000, ...otDays.map((i) => i.pay));
    const maxHours = Math.max(2, ...otDays.map((i) => i.effectiveHours));

    return {
      dayOffCount,
      actualWorkDays,
      hourlyRate,
      totalRawOtHours,
      totalEffectiveOtHours,
      totalOtPay,
      allMonthDays,
      otDays,
      maxPay,
      maxHours,
    };
  }, [workLogs, workLogsMap, monthPrefix, daysInViewMonth, baseSalary]);

  // Tự động cuộn biểu đồ OT đến cột ngày hôm nay khi đang xem tháng hiện tại
  useEffect(() => {
    if (loadingWorkLogs) return;
    const container = otScrollRef.current;
    const target = todayOtBarRef.current;
    if (!container) return;
    if (!target) {
      container.scrollTo({ left: 0 });
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const targetLeft =
      container.scrollLeft +
      (targetRect.left - containerRect.left) -
      container.clientWidth / 2 +
      targetRect.width / 2;
    container.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
  }, [loadingWorkLogs, viewYear, viewMonth, todayISO]);

  const handlePrevMonth = () => {
    setMonthSlideDir("left");
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    setMonthSlideDir("right");
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleCalendarTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    swipedMonthRef.current = false;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleCalendarTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      swipedMonthRef.current = true;
      if (dx < 0) {
        handleNextMonth();
      } else {
        handlePrevMonth();
      }
    }
  };

  const handleCalendarTouchCancel = () => {
    touchStartRef.current = null;
  };

  const handleSelectDay = (date: Date) => {
    if (swipedMonthRef.current) {
      swipedMonthRef.current = false;
      return;
    }
    const iso = toISODateString(date);
    const existingLog = workLogsMap[iso];
    setSelectedDate(date);
    setEditingEventId(null);
    setEventTitle("");
    setEventNote("");
    setModalIsDayOff(Boolean(existingLog?.isDayOff));
    setModalOtHours(existingLog?.otHours ? String(existingLog.otHours) : "");
    setShowEventModal(true);
  };

  useEffect(() => {
    if (!openEventId && !openEventDate) return;
    const matched = openEventId ? events.find((ev) => ev.id === openEventId) : undefined;
    const dateStr = matched?.date || openEventDate;
    if (!dateStr) return;

    const [y, m, d] = dateStr.split("-").map(Number);
    if (y && m && d) {
      const target = new Date(y, m - 1, d);
      setViewYear(y);
      setViewMonth(m - 1);
      const existingLog = workLogsMap[dateStr];
      setSelectedDate(target);
      setEditingEventId(null);
      setEventTitle("");
      setEventNote("");
      setModalIsDayOff(Boolean(existingLog?.isDayOff));
      setModalOtHours(existingLog?.otHours ? String(existingLog.otHours) : "");
      setShowEventModal(true);
      onClearOpenEvent?.();
    }
  }, [openEventId, openEventDate, events, workLogsMap, onClearOpenEvent]);

  const openCreateEventModal = () => {
    setEditingEventId(null);
    setEventTitle("");
    setEventNote("");
    setEventRecurrence("none");
    setEventNotifPriority("important");
    setShowEventFormModal(true);
  };

  const startEditEvent = (ev: CalendarEvent) => {
    const [y, m, d] = ev.date.split("-").map(Number);
    if (y && m && d) {
      setSelectedDate(new Date(y, m - 1, d));
    }
    const existingLog = workLogsMap[ev.date];
    setModalIsDayOff(Boolean(existingLog?.isDayOff));
    setModalOtHours(existingLog?.otHours ? String(existingLog.otHours) : "");
    setEditingEventId(ev.id);
    setEventTitle(ev.title);
    setEventNote(ev.note || "");
    setEventRecurrence(
      ev.isLunarRecurring ? "lunar" : ev.isSolarRecurring ? "solar" : "none"
    );
    setShowEventFormModal(true);
  };

  const handleAddOrUpdateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim()) return;
    setSavingEvent(true);
    try {
      const [ld, lm] = convertSolar2Lunar(
        selectedDate.getDate(),
        selectedDate.getMonth() + 1,
        selectedDate.getFullYear()
      );
      if (editingEventId) {
        await onUpdateEvent(editingEventId, {
          title: eventTitle.trim(),
          note: eventNote.trim(),
          isSolarRecurring: eventRecurrence === "solar",
          isLunarRecurring: eventRecurrence === "lunar",
          ...(eventRecurrence === "lunar" ? { lunarDay: ld, lunarMonth: lm } : {}),
        });
        setEditingEventId(null);
      } else {
        await onAddEvent({
          title: eventTitle.trim(),
          date: selectedISO,
          note: eventNote.trim(),
          notificationPriority: eventNotifPriority,
          ...(eventRecurrence === "solar" ? { isSolarRecurring: true } : {}),
          ...(eventRecurrence === "lunar"
            ? { isLunarRecurring: true, lunarDay: ld, lunarMonth: lm }
            : {}),
        });
      }
      setEventTitle("");
      setEventNote("");
      setEventRecurrence("none");
      setEventNotifPriority("important");
      setShowEventFormModal(false);
    } finally {
      setSavingEvent(false);
    }
  };

  const handleToggleDayOff = async () => {
    const nextDayOff = !modalIsDayOff;
    setModalIsDayOff(nextDayOff);
    const hours = Math.max(0, Number(modalOtHours) || 0);
    await onSaveWorkLog({
      date: selectedISO,
      isDayOff: nextDayOff,
      otHours: hours,
    });
    onNotify?.(
      nextDayOff ? "Đã đánh dấu ngày nghỉ" : "Đã bỏ đánh dấu ngày nghỉ",
      `Ngày ${selectedISO.split("-").reverse().join("/")}`,
      "success"
    );
  };

  const handleSaveModalWorkLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWorkLog(true);
    try {
      const hours = Math.max(0, Number(modalOtHours) || 0);
      await onSaveWorkLog({
        date: selectedISO,
        isDayOff: modalIsDayOff,
        otHours: hours,
      });
      onNotify?.(
        "Đã lưu giờ OT",
        `Ngày ${selectedISO.split("-").reverse().join("/")}: ${hours}h OT`,
        "success"
      );
      setShowEventModal(false);
    } finally {
      setSavingWorkLog(false);
    }
  };

  const handleSalaryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, "");
    try {
      if (!digits) {
        window.localStorage.removeItem(OT_SALARY_CACHE_KEY);
      } else {
        window.localStorage.setItem(OT_SALARY_CACHE_KEY, digits);
      }
    } catch {
      // Ignore localStorage write errors
    }
    if (!digits) {
      setSalaryInput("");
      return;
    }
    setSalaryInput(new Intl.NumberFormat("vi-VN").format(Number(digits)));
  };

  const modalParsedHours = Math.max(0, Number(modalOtHours) || 0);
  const modalEffectiveHours = modalParsedHours >= 2 ? modalParsedHours + 0.5 : modalParsedHours;
  const modalMultiplier = modalIsDayOff ? 2 : 1.5;
  const modalEstimatedPay = modalEffectiveHours * otStats.hourlyRate * modalMultiplier;

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Bảng lịch tháng */}
      <div
        onTouchStart={handleCalendarTouchStart}
        onTouchEnd={handleCalendarTouchEnd}
        onTouchCancel={handleCalendarTouchCancel}
        className="relative overflow-hidden touch-pan-y app-card bg-gradient-to-tr from-sky-50/45 via-white to-violet-50/45 p-4 sm:p-6"
      >
        <div className="pointer-events-none absolute -left-12 -top-12 w-44 h-44 rounded-full bg-sky-400/10" />
        <div className="pointer-events-none absolute -right-10 -bottom-10 w-36 h-36 rounded-full bg-violet-400/10" />
        <div className="pointer-events-none absolute right-14 top-5 w-10 h-10 rounded-2xl rotate-12 border border-brand-200/40 bg-brand-100/25" />
        <div className="relative z-10 flex items-center justify-between mb-5">
          <button
            onClick={handlePrevMonth}
            className="w-11 h-11 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:scale-95 flex items-center justify-center text-slate-700"
            aria-label="Tháng trước"
          >
            <i className="fi fi-rr-angle-left text-base" />
          </button>
          <div className="flex items-center gap-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Tháng {viewMonth + 1} / {viewYear}
            </h3>
            {(viewYear !== today.getFullYear() || viewMonth !== today.getMonth()) && (
              <button
                type="button"
                onClick={() => {
                  const targetKey = today.getFullYear() * 12 + today.getMonth();
                  const currentKey = viewYear * 12 + viewMonth;
                  if (targetKey !== currentKey) {
                    setMonthSlideDir(targetKey > currentKey ? "right" : "left");
                  }
                  setViewYear(today.getFullYear());
                  setViewMonth(today.getMonth());
                }}
                className="px-2.5 py-1 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-bold transition-colors"
              >
                Hôm nay
              </button>
            )}
          </div>
          <button
            onClick={handleNextMonth}
            className="w-11 h-11 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:scale-95 flex items-center justify-center text-slate-700"
            aria-label="Tháng sau"
          >
            <i className="fi fi-rr-angle-right text-base" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center mb-2">
          {WEEKDAYS.map((day, idx) => (
            <div
              key={day}
              className={`text-xs font-semibold py-1.5 ${idx >= 5 ? "text-lunar-600" : "text-slate-500"
                }`}
            >
              {day}
            </div>
          ))}
        </div>

        <div
          key={`${viewYear}-${viewMonth}`}
          className={`grid grid-cols-7 gap-1.5 sm:gap-2 ${
            monthSlideDir === "right"
              ? "animate-screen-right"
              : monthSlideDir === "left"
                ? "animate-screen-left"
                : ""
          }`}
        >
          {calendarCells.map(({ date, inCurrentMonth }) => {
            const iso = toISODateString(date);
            const isToday = iso === todayISO;
            const isSelected = iso === selectedISO && showEventModal;
            const isHighlighted = isSelected || isToday;
            const [ld, lm, , isLeap] = convertSolar2Lunar(
              date.getDate(),
              date.getMonth() + 1,
              date.getFullYear()
            );
            const hasEvent = events.some((e) =>
              doesEventOccurOnDate(e, iso, { lunarDay: ld, lunarMonth: lm, isLeap })
            );
            const { solarHoliday, lunarHoliday } = getHolidayName(
              date.getDate(),
              date.getMonth() + 1,
              ld,
              lm,
              isLeap
            );
            const holidayName = lunarHoliday || solarHoliday;
            const log = workLogsMap[iso];
            const isLunarSpecial = ld === 1 || ld === 15;
            const isSunday = date.getDay() === 0;

            return (
              <button
                key={iso}
                onClick={() => handleSelectDay(date)}
                className={`relative min-h-[62px] sm:min-h-[82px] p-1 sm:p-2 rounded-2xl flex flex-col items-center justify-between border transition-all active:scale-95 ${isSelected
                  ? "app-theme-today border-brand-600 shadow-md ring-2 ring-brand-300 ring-offset-1"
                  : isToday
                    ? "app-theme-today border-brand-600 shadow-md shadow-brand-500/30 ring-2 ring-brand-300/80 ring-offset-1"
                    : hasEvent && inCurrentMonth
                      ? "bg-red-50/80 hover:bg-red-100/70 border-red-200 text-slate-900"
                      : (log?.isDayOff || holidayName) && inCurrentMonth
                        ? "bg-amber-50/80 hover:bg-amber-100/70 border-amber-200 text-slate-900"
                        : inCurrentMonth
                          ? "bg-white hover:bg-slate-50 border-slate-100 text-slate-900"
                          : "bg-slate-50/50 border-transparent text-slate-300"
                  }`}
              >
                <span
                  className={`text-sm sm:text-base font-bold ${isToday ? "font-extrabold" : ""} ${!isHighlighted && isSunday && inCurrentMonth ? "text-lunar-600" : ""
                    }`}
                >
                  {date.getDate()}
                </span>

                {/* Hiển thị ngôi sao ngày lễ, chấm sự kiện & giờ OT / ngày nghỉ ở giữa ô ngày */}
                {(holidayName || hasEvent || (inCurrentMonth && (log?.otHours || log?.isDayOff))) ? (
                  <div className="flex flex-wrap items-center justify-center gap-0.5">
                    {holidayName && (
                      <i
                        title={holidayName}
                        aria-label={holidayName}
                        className={`fi fi-sr-star text-[9px] sm:text-[10px] leading-none shrink-0 ${isHighlighted
                          ? "text-amber-300"
                          : inCurrentMonth
                            ? "text-amber-500"
                            : "text-amber-300"
                          }`}
                      />
                    )}
                    {hasEvent && (
                      <span
                        className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full shrink-0 bg-red-500 ${isHighlighted ? "ring-1 ring-white/90" : ""
                          }`}
                      />
                    )}
                    {inCurrentMonth && log?.isDayOff && (
                      <span
                        className={`text-[9px] px-1 rounded font-bold ${isHighlighted ? "bg-white/25 text-white" : "bg-amber-200/80 text-amber-900"
                          }`}
                      >
                        Nghỉ
                      </span>
                    )}
                    {inCurrentMonth && log?.otHours > 0 && (
                      <span
                        className={`text-[9px] px-1 rounded font-bold ${isHighlighted
                          ? "bg-white/25 text-white"
                          : "app-ot-badge bg-emerald-100 text-emerald-700"
                          }`}
                      >
                        +{log.otHours}h
                      </span>
                    )}
                  </div>
                ) : null}

                <span
                  className={`text-[10px] sm:text-xs font-medium ${isHighlighted
                    ? "text-white/90"
                    : isLunarSpecial && inCurrentMonth
                      ? "text-lunar-600 font-semibold"
                      : inCurrentMonth
                        ? "text-slate-400"
                        : "text-slate-300"
                    }`}
                >
                  {ld === 1 ? `${ld}/${lm}` : ld}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Biểu đồ OT theo ngày trong tháng (nút Tính lương OT mở popup) */}
      <div className="relative overflow-hidden app-card bg-gradient-to-br from-emerald-50/50 via-white to-teal-50/50 p-4 sm:p-6 space-y-4">
        <div className="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full bg-emerald-400/15" />
        <div className="pointer-events-none absolute -left-8 -bottom-8 w-28 h-28 rounded-full bg-teal-400/15" />

        <div className="relative z-10 !mt-0 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
              <i className="fi fi-rr-clock text-emerald-600" />
              <span>OT (Tháng {viewMonth + 1})</span>
            </h3>
            <span className="app-ot-badge px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold">
              {otStats.totalEffectiveOtHours}h
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowSalaryModal(true)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl app-theme-btn hover:opacity-95 active:scale-95 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-sm transition-all"
          >
            <i className="fi fi-rr-calculator text-xs sm:text-sm" />
            <span>OT</span>
          </button>
        </div>

        {/* Biểu đồ cột OT theo từng ngày */}
        <div className="relative z-10 p-3.5 sm:p-4 rounded-2xl bg-white/90 border border-slate-200/80">
          <OtChartLegend className="justify-end mb-1" />

          <div ref={otScrollRef} className="overflow-x-auto pb-2 -mx-1 px-1">
            {loadingWorkLogs ? (
              <LoadingState compact variant="chart" label="Đang tải dữ liệu OT..." />
            ) : (
              <div className="flex items-end gap-2 min-w-max pt-4">
                {otStats.allMonthDays.map((item) => {
                  const isToday = item.date === todayISO;

                  return (
                    <button
                      key={item.date}
                      ref={isToday ? todayOtBarRef : undefined}
                      aria-current={isToday ? "date" : undefined}
                      type="button"
                      onClick={() => handleSelectDay(new Date(viewYear, viewMonth, item.day))}
                      title={formatOtTooltip(
                        item.day,
                        viewMonth + 1,
                        item.rawHours,
                        item.effectiveHours,
                        item.isDayOff
                      )}
                      className={`w-8 sm:w-9 flex flex-col items-center group shrink-0 rounded-xl py-1 transition-colors ${isToday
                        ? "bg-emerald-50/90 ring-1 ring-emerald-400/70"
                        : ""
                        }`}
                    >
                      {/* Nhãn giờ OT phía trên cột */}
                      <span className="text-[10px] font-bold text-slate-700 h-4 flex items-center justify-center whitespace-nowrap">
                        {item.rawHours > 0 ? `${item.effectiveHours}h` : ""}
                      </span>

                      {/* Vùng cột đứng */}
                      <OtStackedBar
                        rawHours={item.rawHours}
                        effectiveHours={item.effectiveHours}
                        maxHours={otStats.maxHours}
                        isDayOff={item.isDayOff}
                        heightClass="h-28"
                        barClassName="transition-all group-hover:opacity-85"
                      />

                      {/* Nhãn ngày */}
                      <span
                        className={`mt-1.5 text-[11px] font-semibold ${isToday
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
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Danh sách sự kiện trong tháng */}
      <div className="relative overflow-hidden app-card bg-gradient-to-bl from-amber-50/45 via-white to-indigo-50/45 p-3.5 sm:p-5">
        <div className="pointer-events-none absolute -left-8 -bottom-8 w-28 h-28 rounded-full bg-amber-400/15" />
        <div className="pointer-events-none absolute right-8 -top-6 w-20 h-20 rounded-full border border-indigo-200/50" />
        <h3 className="relative z-10 font-bold text-slate-900 text-sm sm:text-base mb-3">
          Sự kiện tháng {viewMonth + 1} ({monthEvents.length})
        </h3>
        {loadingEvents ? (
          <LoadingState compact label="Đang tải sự kiện..." />
        ) : monthEvents.length === 0 ? (
          <p className="text-sm text-slate-400">Chạm vào một ngày trên lịch để tạo sự kiện.</p>
        ) : (
          <div className="relative z-10 divide-y divide-slate-200/90">
            {monthEvents.map(({ event: ev, occurrenceDate }) => {
              const [, evMonth, evDay] = occurrenceDate.split("-");
              const rowKey = `month-${ev.id}-${occurrenceDate}`;
              return (
                <SwipeableRow
                  key={rowKey}
                  isOpen={openSwipedEventKey === rowKey}
                  onOpenChange={(open) => setOpenSwipedEventKey(open ? rowKey : null)}
                  onSelect={() => {
                    const [y, m, d] = occurrenceDate.split("-").map(Number);
                    if (y && m && d) handleSelectDay(new Date(y, m - 1, d));
                  }}
                  onImmediateDelete={async () => {
                    await onDeleteEvent(ev.id);
                    setOpenSwipedEventKey((prev) => (prev === rowKey ? null : prev));
                  }}
                  deleteAriaLabel="Xóa sự kiện ngay"
                  containerClassName="rounded-lg"
                  contentClassName="cursor-pointer py-2 px-1.5 bg-white hover:bg-slate-50 transition-colors flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-brand-100/80 text-brand-600 flex items-center justify-center shrink-0">
                      <i
                        className={`fi ${ev.isLunarRecurring || ev.isSolarRecurring
                          ? "fi-rr-refresh"
                          : "fi-rr-calendar-day"
                          } text-xs`}
                      />
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-brand-50 border border-brand-200/60 text-brand-700 text-[11px] font-bold shrink-0 tabular-nums">
                      {evDay}/{evMonth}
                    </span>
                    <p className="text-xs sm:text-sm text-slate-900 truncate">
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
                  <div
                    className="shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ActionMenu
                      onEdit={() => startEditEvent(ev)}
                      onDelete={() => setConfirmDeleteEvent(ev)}
                    />
                  </div>
                </SwipeableRow>
              );
            })}
          </div>
        )}
      </div>

      {/* Khối tra cứu lịch cắt điện ở cuối màn hình Calendar */}
      <button
        type="button"
        onClick={() => setShowPowerModal(true)}
        className="w-full text-left relative overflow-hidden app-card bg-gradient-to-br from-white via-white to-amber-50/60 p-4 sm:p-5 hover:shadow-md active:scale-[0.99] transition-all flex items-center justify-between gap-3"
      >
        <div className="pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full bg-amber-400/15" />
        <div className="pointer-events-none absolute -left-8 -bottom-8 w-24 h-24 rounded-full bg-orange-400/10" />
        <div className="relative z-10 flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
            <i className="fi fi-rr-bolt text-lg leading-none" />
          </span>
          <div className="min-w-0">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">
              Lịch cắt điện
            </h3>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              Điện lực Yên Khánh · Ninh Bình
            </p>
          </div>
        </div>
        <i className="relative z-10 fi fi-rr-angle-small-right text-xl text-slate-400 shrink-0" />
      </button>

      {/* Popup tạo & xem sự kiện + chấm công OT khi click vào ngày */}
      <Modal
        open={showEventModal}
        onClose={() => setShowEventModal(false)}
        size="md"
        mobileSheet
        zIndex={90}
        bodyClassName="space-y-3.5 sm:space-y-5"
        customHeader={
          <div className="min-w-0">
            <p className="text-xs font-bold text-brand-600 uppercase">
              {getWeekdayNameVi(selectedDate)}
            </p>
            <h4 className="text-lg font-bold text-slate-900 mt-0.5 flex items-baseline gap-2 flex-wrap">
              <span>
                {String(selectedDate.getDate()).padStart(2, "0")}/
                {String(selectedDate.getMonth() + 1).padStart(2, "0")}/{selectedDate.getFullYear()}
              </span>
              <span className="text-xs font-semibold text-slate-400">
                (ÂL: {selectedLunar.lunarDay}/{selectedLunar.lunarMonth}
                {selectedLunar.isLeap ? " nhuận" : ""})
              </span>
            </h4>
          </div>
        }
        headerActions={
          <button
            type="button"
            onClick={handleToggleDayOff}
            title={modalIsDayOff ? "Đang đánh dấu ngày nghỉ (bấm để bỏ)" : "Đánh dấu ngày nghỉ"}
            aria-label="Đánh dấu ngày nghỉ"
            className={`h-9 px-2.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 ${modalIsDayOff
              ? "bg-amber-500 border-amber-500 text-white shadow-xs"
              : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-amber-50 hover:border-amber-200 hover:text-amber-700"
              }`}
          >
            <i className="fi fi-rr-umbrella-beach text-sm" />
          </button>
        }
      >

        {(selectedLunar.solarHoliday || selectedLunar.lunarHoliday) && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-100 text-amber-800 text-xs font-semibold flex items-center gap-2">
            <i className="fi fi-sr-star text-amber-500" />
            <span>{selectedLunar.lunarHoliday || selectedLunar.solarHoliday}</span>
          </div>
        )}

        {/* Nhập giờ Tăng ca (OT) */}
        <form
          onSubmit={handleSaveModalWorkLog}
          className="app-ot-panel p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-3"
        >
          <h5 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <i className="app-ot-text fi fi-rr-clock text-emerald-600" />
            <span>OT</span>
          </h5>

          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              max={24}
              step={0.5}
              value={modalOtHours}
              onChange={(e) => setModalOtHours(e.target.value)}
              placeholder="Số giờ OT..."
              className="app-input !bg-white flex-1"
            />
            <button
              type="submit"
              disabled={savingWorkLog}
              className="min-h-[48px] px-4 rounded-2xl app-theme-btn hover:opacity-95 active:scale-95 text-white text-sm font-semibold shrink-0 shadow-sm transition-all"
            >
              {savingWorkLog ? "Lưu..." : "Lưu lại"}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {["1", "1.5", "2", "2.5", "3"].map((h) => {
              const active = modalOtHours === h;
              return (
                <button
                  key={h}
                  type="button"
                  disabled={savingWorkLog}
                  onClick={async () => {
                    const parsed = Number(h);
                    setModalOtHours(h);
                    setSavingWorkLog(true);
                    try {
                      await onSaveWorkLog({
                        date: selectedISO,
                        isDayOff: modalIsDayOff,
                        otHours: parsed,
                      });
                      onNotify?.(
                        "Đã lưu giờ OT",
                        `Ngày ${selectedISO.split("-").reverse().join("/")}: ${parsed}h OT`,
                        "success"
                      );
                      setShowEventModal(false);
                    } finally {
                      setSavingWorkLog(false);
                    }
                  }}
                  className={`px-3 py-1 rounded-xl border text-xs font-bold transition-all active:scale-95 disabled:opacity-50 ${active
                    ? "app-theme-btn border-transparent text-white shadow-xs"
                    : "app-ot-chip bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-100/70"
                    }`}
                >
                  {h}h
                </button>
              );
            })}
            {(modalOtHours !== "" || (workLogsMap[selectedISO]?.otHours || 0) > 0) && (
              <button
                type="button"
                disabled={savingWorkLog}
                onClick={async () => {
                  setModalOtHours("");
                  if ((workLogsMap[selectedISO]?.otHours || 0) > 0) {
                    setSavingWorkLog(true);
                    try {
                      await onSaveWorkLog({
                        date: selectedISO,
                        isDayOff: modalIsDayOff,
                        otHours: 0,
                      });
                      onNotify?.(
                        "Đã xóa giờ OT",
                        `Ngày ${selectedISO.split("-").reverse().join("/")}`,
                        "success"
                      );
                      setShowEventModal(false);
                    } finally {
                      setSavingWorkLog(false);
                    }
                  }
                }}
                title="Xóa OT"
                aria-label="Xóa OT"
                className="px-2.5 py-1 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center justify-center transition-all active:scale-95 disabled:opacity-50"
              >
                <i className="fi fi-rr-cross-small text-sm" />
              </button>
            )}
          </div>

          {modalParsedHours > 0 && baseSalary > 0 && (
            <p className="app-ot-text text-xs text-emerald-800 font-medium">
              Ước tính lương OT: <strong>{formatVND(Math.round(modalEstimatedPay))}</strong>
            </p>
          )}
        </form>

        {/* Danh sách sự kiện trong ngày + nút mở popup thêm sự kiện */}
        <div className="space-y-2.5 pt-1 border-t border-slate-100">
          <div className="flex items-center justify-between pt-2 gap-2">
            <span className="text-xs font-bold text-slate-600 uppercase flex items-center gap-1.5">
              <i className="fi fi-rr-calendar text-brand-600" />
              <span>Sự kiện ({selectedDayEvents.length})</span>
            </span>
            {selectedDayEvents.length > 0 && (
              <button
                type="button"
                onClick={openCreateEventModal}
                className="min-h-[34px] px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 active:scale-95 text-white text-xs font-semibold flex items-center gap-1.5 transition-all"
              >
                <i className="fi fi-rr-plus-small text-sm" />
                <span>Thêm sự kiện</span>
              </button>
            )}
          </div>

          {selectedDayEvents.length === 0 ? (
            <button
              type="button"
              onClick={openCreateEventModal}
              aria-label="Thêm sự kiện"
              className="w-full py-5 px-4 rounded-2xl bg-slate-50/80 hover:bg-brand-50/50 border border-dashed border-slate-200 hover:border-brand-300 flex flex-col items-center text-center gap-2 transition-all active:scale-[0.99] cursor-pointer group"
            >
              {/* Ảnh minh họa No Data kiêm nút bấm thêm sự kiện */}
              <svg
                viewBox="0 0 120 96"
                className="w-24 h-20 transition-transform duration-200 group-hover:scale-105"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <ellipse cx="60" cy="84" rx="42" ry="7" fill="#E2E8F0" />
                <rect
                  x="24"
                  y="18"
                  width="72"
                  height="60"
                  rx="14"
                  fill="#FFFFFF"
                  stroke="#CBD5E1"
                  strokeWidth="2.5"
                />
                <path
                  d="M24 32C24 24.268 30.268 18 38 18H82C89.732 18 96 24.268 96 32V38H24V32Z"
                  fill="rgb(var(--brand-50))"
                />
                <rect x="40" y="11" width="6" height="12" rx="3" fill="rgb(var(--brand-500))" />
                <rect x="74" y="11" width="6" height="12" rx="3" fill="rgb(var(--brand-500))" />
                <circle cx="48" cy="54" r="3" fill="#94A3B8" />
                <circle cx="72" cy="54" r="3" fill="#94A3B8" />
                <path
                  d="M52 65C55 62.5 65 62.5 68 65"
                  stroke="#94A3B8"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="90" cy="24" r="9" fill="rgb(var(--brand-100))" />
                <path
                  d="M90 20.5V27.5M86.5 24H93.5"
                  stroke="rgb(var(--brand-600))"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <p className="text-xs font-medium text-slate-500 group-hover:text-brand-600 transition-colors">
                Chưa có sự kiện nào · Chạm để thêm
              </p>
            </button>
          ) : (
            <div className="divide-y divide-slate-200/90">
              {selectedDayEvents.map((ev) => {
                const rowKey = `day-${ev.id}`;
                return (
                  <SwipeableRow
                    key={rowKey}
                    isOpen={openSwipedEventKey === rowKey}
                    onOpenChange={(open) => setOpenSwipedEventKey(open ? rowKey : null)}
                    onImmediateDelete={async () => {
                      await onDeleteEvent(ev.id);
                      setOpenSwipedEventKey((prev) => (prev === rowKey ? null : prev));
                    }}
                    deleteAriaLabel="Xóa sự kiện ngay"
                    containerClassName="rounded-lg"
                    contentClassName="py-2 px-1 bg-white flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="w-6 h-6 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                        <i
                          className={`fi ${ev.isLunarRecurring || ev.isSolarRecurring
                            ? "fi-rr-refresh"
                            : "fi-sr-calendar-star"
                            } text-xs`}
                        />
                      </span>
                      <p className="text-xs sm:text-sm text-slate-900 truncate">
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

                    <div
                      className="shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ActionMenu
                        onEdit={() => startEditEvent(ev)}
                        onDelete={() => setConfirmDeleteEvent(ev)}
                      />
                    </div>
                  </SwipeableRow>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* Popup Thêm / Sửa sự kiện */}
      <Modal
        open={showEventFormModal}
        onClose={() => setShowEventFormModal(false)}
        size="md"
        zIndex={95}
        title={
          editingEventId
            ? "Sửa sự kiện"
            : `Thêm sự kiện (${String(selectedDate.getDate()).padStart(2, "0")}/${String(
              selectedDate.getMonth() + 1
            ).padStart(2, "0")})`
        }
        icon={editingEventId ? "fi-rr-edit" : "fi-rr-calendar-plus"}
        iconClassName="text-brand-600"
      >
        <form onSubmit={handleAddOrUpdateEvent} className="space-y-3">
          <input
            type="text"
            required
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            placeholder="Tên sự kiện..."
            className="app-input"
            autoFocus
          />
          <textarea
            rows={3}
            value={eventNote}
            onChange={(e) => setEventNote(e.target.value)}
            placeholder="Ghi chú (tùy chọn)"
            className="app-input resize-y min-h-[84px]"
          />
          {!editingEventId && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Mức độ quan trọng
              </label>
              <div
                role="radiogroup"
                aria-label="Mức độ quan trọng"
                className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/70"
              >
                {(
                  [
                    {
                      id: "normal",
                      label: "Thường",
                      icon: "fi-rr-bell",
                      activeClass: "bg-white text-brand-700 shadow-sm ring-1 ring-brand-200/80",
                      iconActiveClass: "text-brand-600",
                    },
                    {
                      id: "important",
                      label: "Quan trọng",
                      icon: "fi-sr-star",
                      activeClass: "bg-white text-amber-700 shadow-sm ring-1 ring-amber-200/90",
                      iconActiveClass: "text-amber-500",
                    },
                    {
                      id: "urgent",
                      label: "Khẩn cấp",
                      icon: "fi-sr-bell-ring",
                      activeClass: "bg-white text-rose-700 shadow-sm ring-1 ring-rose-200/90",
                      iconActiveClass: "text-rose-500",
                    },
                  ] as const
                ).map((opt) => {
                  const selected = eventNotifPriority === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setEventNotifPriority(opt.id)}
                      className={`min-h-[40px] py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.97] ${selected
                        ? opt.activeClass
                        : "text-slate-500 hover:text-slate-800 hover:bg-white/60"
                        }`}
                    >
                      <i className={`fi ${opt.icon} text-xs ${selected ? opt.iconActiveClass : "text-slate-400"}`} />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Lặp lại hàng năm
            </label>
            <div
              role="radiogroup"
              aria-label="Lặp lại hàng năm"
              className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/70"
            >
              {(
                [
                  {
                    id: "none",
                    label: "Không lặp",
                    icon: "fi-rr-calendar",
                    activeClass: "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/90",
                    iconActiveClass: "text-brand-600",
                  },
                  {
                    id: "lunar",
                    label: "Âm lịch",
                    icon: "fi-rr-moon",
                    activeClass: "bg-white text-amber-700 shadow-sm ring-1 ring-amber-200/90",
                    iconActiveClass: "text-amber-500",
                  },
                  {
                    id: "solar",
                    label: "Dương lịch",
                    icon: "fi-rr-sun",
                    activeClass: "bg-white text-sky-700 shadow-sm ring-1 ring-sky-200/90",
                    iconActiveClass: "text-sky-500",
                  },
                ] as const
              ).map((opt) => {
                const selected = eventRecurrence === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setEventRecurrence(opt.id)}
                    className={`min-h-[40px] py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.97] ${selected
                      ? opt.activeClass
                      : "text-slate-500 hover:text-slate-800 hover:bg-white/60"
                      }`}
                  >
                    <i className={`fi ${opt.icon} text-xs ${selected ? opt.iconActiveClass : "text-slate-400"}`} />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
            {eventRecurrence === "lunar" && (
              <p className="text-[11px] text-amber-700 mt-1.5 font-medium">
                Sẽ tự động nhắc vào ngày {selectedLunar.lunarDay}/{selectedLunar.lunarMonth} Âm lịch hàng năm.
              </p>
            )}
          </div>
          <button type="submit" disabled={savingEvent} className="app-btn-primary">
            <i className={`fi ${editingEventId ? "fi-rr-check" : "fi-rr-plus"} text-sm`} />
            <span>
              {savingEvent
                ? "Đang lưu..."
                : editingEventId
                  ? "Cập nhật sự kiện"
                  : "Tạo sự kiện"}
            </span>
          </button>
        </form>
      </Modal>

      {/* Popup Tính lương OT */}
      <Modal
        open={showSalaryModal}
        onClose={() => setShowSalaryModal(false)}
        size="md"
        zIndex={90}
        title={`Tính lương OT (Tháng ${viewMonth + 1})`}
        icon="fi-rr-calculator"
        iconClassName="text-emerald-600"
        bodyClassName="space-y-4"
      >

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Lương cơ bản (VNĐ)
          </label>
          <div className="relative">
            <input
              type={showSalary ? "text" : "password"}
              inputMode="numeric"
              value={salaryInput}
              onChange={handleSalaryChange}
              placeholder="Nhập lương cơ bản (***)"
              className="app-input !pr-11 font-bold"
              autoFocus
            />
            <button
              type="button"
              onClick={() => setShowSalary((prev) => !prev)}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 flex items-center justify-center"
              aria-label={showSalary ? "Ẩn lương cơ bản" : "Hiện lương cơ bản"}
              title={showSalary ? "Ẩn lương cơ bản" : "Hiện lương cơ bản"}
            >
              <i className={`fi ${showSalary ? "fi-rr-eye-crossed" : "fi-rr-eye"} text-base`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
            <p className="text-[11px] font-semibold text-slate-500 uppercase">Ngày làm thực tế</p>
            <p className="text-lg font-bold text-slate-900 mt-1">
              {otStats.actualWorkDays} ngày
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Trừ {otStats.dayOffCount} ngày nghỉ
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
            <p className="text-[11px] font-semibold text-slate-500 uppercase">Lương 1 giờ</p>
            <p className="text-lg font-bold text-brand-700 mt-1">
              {formatVND(Math.round(otStats.hourlyRate))}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
            <p className="text-[11px] font-semibold text-slate-500 uppercase">Tổng giờ OT</p>
            <p className="app-ot-text text-lg font-bold text-emerald-700 mt-1">
              {otStats.totalEffectiveOtHours} giờ
            </p>
          </div>

          <div className="p-3.5 rounded-2xl app-theme-btn shadow-sm">
            <p className="text-[11px] font-semibold text-white/80 uppercase">Tổng lương OT</p>
            <p className="text-lg font-extrabold mt-1">
              {formatVND(Math.round(otStats.totalOtPay))}
            </p>
          </div>
        </div>
      </Modal>

      <PowerOutageModal
        open={showPowerModal}
        onClose={() => setShowPowerModal(false)}
      />

      <ConfirmModal
        open={Boolean(confirmDeleteEvent)}
        title="Xác nhận xóa sự kiện"
        message={
          confirmDeleteEvent
            ? `Bạn có chắc muốn xóa sự kiện "${confirmDeleteEvent.title}"?`
            : ""
        }
        onCancel={() => setConfirmDeleteEvent(null)}
        onConfirm={async () => {
          if (confirmDeleteEvent) {
            await onDeleteEvent(confirmDeleteEvent.id);
            setConfirmDeleteEvent(null);
          }
        }}
      />
    </div>
  );
}
