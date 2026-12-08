"use client";

import React, { useMemo, useState } from "react";
import {
  convertLunar2Solar,
  convertSolar2Lunar,
  getLunarDateInfo,
  getWeekdayNameVi,
} from "@/lib/lunar";
import { toISODateString } from "@/lib/format";
import { CalendarEvent } from "@/types";

interface LunarCalendarViewProps {
  events: CalendarEvent[];
  onAddEvent: (data: Omit<CalendarEvent, "id" | "userId" | "createdAt">) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
}

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export default function LunarCalendarView({
  events,
  onAddEvent,
  onDeleteEvent,
}: LunarCalendarViewProps) {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0..11
  const [selectedDate, setSelectedDate] = useState<Date>(today);

  // Form thêm sự kiện
  const [eventTitle, setEventTitle] = useState("");
  const [eventNote, setEventNote] = useState("");
  const [savingEvent, setSavingEvent] = useState(false);

  // Công cụ đổi ngày nhanh
  const [convDay, setConvDay] = useState(today.getDate());
  const [convMonth, setConvMonth] = useState(today.getMonth() + 1);
  const [convYear, setConvYear] = useState(today.getFullYear());
  const [convMode, setConvMode] = useState<"solar2lunar" | "lunar2solar">("solar2lunar");

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Thứ 2 = 0 ... Chủ Nhật = 6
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
  const selectedDayEvents = events.filter((e) => e.date === selectedISO);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(now);
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim()) return;
    setSavingEvent(true);
    try {
      await onAddEvent({
        title: eventTitle.trim(),
        date: selectedISO,
        note: eventNote.trim(),
      });
      setEventTitle("");
      setEventNote("");
    } finally {
      setSavingEvent(false);
    }
  };

  const convertedResult = useMemo(() => {
    if (convMode === "solar2lunar") {
      const [ld, lm, ly, leap] = convertSolar2Lunar(convDay, convMonth, convYear);
      return `Âm lịch: ${ld}/${lm}/${ly}${leap ? " (Nhuận)" : ""}`;
    } else {
      const [sd, sm, sy] = convertLunar2Solar(convDay, convMonth, convYear, false);
      if (sd === 0) return "Ngày âm lịch không hợp lệ";
      return `Dương lịch: ${sd}/${sm}/${sy}`;
    }
  }, [convDay, convMonth, convYear, convMode]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Lịch Âm Dương</h2>
          <p className="text-sm text-slate-500">
            Tra cứu ngày tốt xấu, Can Chi, Giờ Hoàng Đạo và ghi chú sự kiện
          </p>
        </div>
        <button
          onClick={handleJumpToday}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700"
        >
          <i className="fi fi-rr-calendar-clock text-brand-600" />
          <span>Hôm nay</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Bảng lịch tháng */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-4 sm:p-6 border border-slate-200/80 shadow-soft">
          <div className="flex items-center justify-between mb-5">
            <button
              onClick={handlePrevMonth}
              className="w-9 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600"
              aria-label="Tháng trước"
            >
              <i className="fi fi-rr-angle-left" />
            </button>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Tháng {viewMonth + 1} / {viewYear}
            </h3>
            <button
              onClick={handleNextMonth}
              className="w-9 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600"
              aria-label="Tháng sau"
            >
              <i className="fi fi-rr-angle-right" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center mb-2">
            {WEEKDAYS.map((day, idx) => (
              <div
                key={day}
                className={`text-xs font-semibold py-1.5 ${
                  idx >= 5 ? "text-lunar-600" : "text-slate-500"
                }`}
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {calendarCells.map(({ date, inCurrentMonth }) => {
              const iso = toISODateString(date);
              const isToday = iso === todayISO;
              const isSelected = iso === selectedISO;
              const [ld, lm] = convertSolar2Lunar(
                date.getDate(),
                date.getMonth() + 1,
                date.getFullYear()
              );
              const hasEvent = events.some((e) => e.date === iso);
              const isLunarSpecial = ld === 1 || ld === 15;
              const isSunday = date.getDay() === 0;

              return (
                <button
                  key={iso}
                  onClick={() => setSelectedDate(date)}
                  className={`relative min-h-[54px] sm:min-h-[68px] p-1.5 sm:p-2 rounded-2xl flex flex-col items-center justify-between border transition-all ${
                    isSelected
                      ? "bg-brand-600 text-white border-brand-600 shadow-sm"
                      : isToday
                      ? "bg-brand-50 text-brand-700 border-brand-200"
                      : inCurrentMonth
                      ? "bg-white hover:bg-slate-50 border-slate-100 text-slate-900"
                      : "bg-slate-50/50 border-transparent text-slate-300"
                  }`}
                >
                  <span
                    className={`text-sm sm:text-base font-bold ${
                      !isSelected && isSunday && inCurrentMonth ? "text-lunar-600" : ""
                    }`}
                  >
                    {date.getDate()}
                  </span>
                  <span
                    className={`text-[10px] sm:text-[11px] font-medium ${
                      isSelected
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

                  {hasEvent && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full absolute top-1.5 right-1.5 ${
                        isSelected ? "bg-amber-300" : "bg-brand-500"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Panel Chi tiết ngày & Đổi ngày */}
        <div className="space-y-5">
          {/* Chi tiết ngày đang chọn */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs font-semibold text-brand-600 uppercase">
                  {getWeekdayNameVi(selectedDate)}
                </span>
                <h3 className="text-xl font-bold text-slate-900 mt-0.5">
                  {selectedDate.getDate()} tháng {selectedDate.getMonth() + 1},{" "}
                  {selectedDate.getFullYear()}
                </h3>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                  selectedLunar.isHoangDaoDay
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {selectedLunar.isHoangDaoDay ? "Ngày Hoàng Đạo" : "Ngày Bình Thường"}
              </span>
            </div>

            <div className="py-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Âm lịch:</span>
                <span className="font-bold text-lunar-600">
                  {selectedLunar.lunarDay}/{selectedLunar.lunarMonth}/{selectedLunar.lunarYear}
                  {selectedLunar.isLeap ? " (Nhuận)" : ""}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Năm / Tháng:</span>
                <span className="font-medium text-slate-800">
                  {selectedLunar.canChiYear} · {selectedLunar.canChiMonth}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Ngày:</span>
                <span className="font-medium text-slate-800">{selectedLunar.canChiDay}</span>
              </div>

              {(selectedLunar.solarHoliday || selectedLunar.lunarHoliday) && (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-100 text-amber-800 text-xs font-semibold flex items-center gap-2">
                  <i className="fi fi-sr-star text-amber-500" />
                  <span>{selectedLunar.lunarHoliday || selectedLunar.solarHoliday}</span>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold text-slate-500 mb-2">Giờ Hoàng Đạo:</p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedLunar.gioHoangDao.map((g) => (
                    <span
                      key={g}
                      className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-medium"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Sự kiện trong ngày */}
            <div className="pt-4 border-t border-slate-100">
              <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2.5">
                Sự kiện ngày {selectedDate.getDate()}/{selectedDate.getMonth() + 1}
              </h4>

              {selectedDayEvents.length > 0 && (
                <div className="space-y-2 mb-3">
                  {selectedDayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-2.5 rounded-xl bg-brand-50/70 border border-brand-100 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900">{ev.title}</p>
                        {ev.note && <p className="text-[11px] text-slate-500 mt-0.5">{ev.note}</p>}
                      </div>
                      <button
                        onClick={() => onDeleteEvent(ev.id)}
                        className="text-slate-400 hover:text-lunar-600 p-1"
                        title="Xóa sự kiện"
                      >
                        <i className="fi fi-rr-trash text-xs" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddEvent} className="space-y-2">
                <input
                  type="text"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="Thêm nhắc nhở / sự kiện..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={eventNote}
                    onChange={(e) => setEventNote(e.target.value)}
                    placeholder="Ghi chú (tùy chọn)"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  <button
                    type="submit"
                    disabled={savingEvent}
                    className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shrink-0"
                  >
                    Lưu
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Công cụ chuyển đổi Âm - Dương nhanh */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft">
            <h4 className="font-semibold text-slate-900 text-sm flex items-center gap-2 mb-3">
              <i className="fi fi-rr-refresh text-brand-600" />
              <span>Đổi ngày Âm ↔ Dương</span>
            </h4>

            <div className="flex rounded-xl bg-slate-100 p-1 mb-3 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setConvMode("solar2lunar")}
                className={`flex-1 py-1.5 rounded-lg transition-colors ${
                  convMode === "solar2lunar" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                }`}
              >
                Dương → Âm
              </button>
              <button
                type="button"
                onClick={() => setConvMode("lunar2solar")}
                className={`flex-1 py-1.5 rounded-lg transition-colors ${
                  convMode === "lunar2solar" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                }`}
              >
                Âm → Dương
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-3">
              <input
                type="number"
                min={1}
                max={31}
                value={convDay}
                onChange={(e) => setConvDay(Number(e.target.value) || 1)}
                className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs text-center"
                placeholder="Ngày"
              />
              <input
                type="number"
                min={1}
                max={12}
                value={convMonth}
                onChange={(e) => setConvMonth(Number(e.target.value) || 1)}
                className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs text-center"
                placeholder="Tháng"
              />
              <input
                type="number"
                min={1900}
                max={2100}
                value={convYear}
                onChange={(e) => setConvYear(Number(e.target.value) || 2026)}
                className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs text-center"
                placeholder="Năm"
              />
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-center text-sm font-bold text-brand-700">
              {convertedResult}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
