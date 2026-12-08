"use client";

import React, { useEffect, useMemo, useState } from "react";
import { convertSolar2Lunar, getLunarDateInfo, getWeekdayNameVi } from "@/lib/lunar";
import { toISODateString } from "@/lib/format";
import { CalendarEvent } from "@/types";
import ActionMenu from "@/components/ActionMenu";
import ConfirmModal from "@/components/ConfirmModal";

interface LunarCalendarViewProps {
  events: CalendarEvent[];
  onAddEvent: (data: Omit<CalendarEvent, "id" | "userId" | "createdAt">) => Promise<void>;
  onUpdateEvent: (
    id: string,
    data: Partial<Pick<CalendarEvent, "title" | "note" | "date">>
  ) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
}

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export default function LunarCalendarView({
  events,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
}: LunarCalendarViewProps) {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0..11
  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const [showEventModal, setShowEventModal] = useState(false);

  // Form thêm / sửa sự kiện trong popup
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState("");
  const [eventNote, setEventNote] = useState("");
  const [savingEvent, setSavingEvent] = useState(false);
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState<CalendarEvent | null>(null);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowEventModal(false);
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, []);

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
  const selectedDayEvents = events.filter((e) => e.date === selectedISO);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}`;
  const monthEvents = useMemo(
    () =>
      events
        .filter((e) => e.date.startsWith(monthPrefix))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [events, monthPrefix]
  );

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

  const handleSelectDay = (date: Date) => {
    setSelectedDate(date);
    setEditingEventId(null);
    setEventTitle("");
    setEventNote("");
    setShowEventModal(true);
  };

  const startEditEvent = (ev: CalendarEvent) => {
    const [y, m, d] = ev.date.split("-").map(Number);
    if (y && m && d) {
      setSelectedDate(new Date(y, m - 1, d));
    }
    setEditingEventId(ev.id);
    setEventTitle(ev.title);
    setEventNote(ev.note || "");
    setShowEventModal(true);
  };

  const handleAddOrUpdateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim()) return;
    setSavingEvent(true);
    try {
      if (editingEventId) {
        await onUpdateEvent(editingEventId, {
          title: eventTitle.trim(),
          note: eventNote.trim(),
        });
        setEditingEventId(null);
      } else {
        await onAddEvent({
          title: eventTitle.trim(),
          date: selectedISO,
          note: eventNote.trim(),
        });
      }
      setEventTitle("");
      setEventNote("");
    } finally {
      setSavingEvent(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Bảng lịch tháng */}
      <div className="app-card p-4 sm:p-6">
        <div className="flex items-center justify-between mb-5">
          <button
            onClick={handlePrevMonth}
            className="w-11 h-11 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:scale-95 flex items-center justify-center text-slate-700"
            aria-label="Tháng trước"
          >
            <i className="fi fi-rr-angle-left text-base" />
          </button>
          <h3 className="text-base sm:text-lg font-bold text-slate-900">
            Tháng {viewMonth + 1} / {viewYear}
          </h3>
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
              className={`text-xs font-semibold py-1.5 ${
                idx >= 5 ? "text-lunar-600" : "text-slate-500"
              }`}
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {calendarCells.map(({ date, inCurrentMonth }) => {
            const iso = toISODateString(date);
            const isToday = iso === todayISO;
            const isSelected = iso === selectedISO && showEventModal;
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
                onClick={() => handleSelectDay(date)}
                className={`relative min-h-[58px] sm:min-h-[76px] p-1.5 sm:p-2.5 rounded-2xl flex flex-col items-center justify-between border transition-all active:scale-95 ${
                  isSelected
                    ? "bg-brand-600 text-white border-brand-600 shadow-sm"
                    : isToday
                    ? "bg-brand-50 text-brand-700 border-brand-300"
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
                  className={`text-[10px] sm:text-xs font-medium ${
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
                    className={`w-2 h-2 rounded-full absolute top-1.5 right-1.5 ${
                      isSelected ? "bg-amber-300" : "bg-brand-500"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Danh sách sự kiện trong tháng */}
      <div className="app-card p-5">
        <h3 className="font-bold text-slate-900 text-sm sm:text-base mb-3">
          Sự kiện tháng {viewMonth + 1} ({monthEvents.length})
        </h3>
        {monthEvents.length === 0 ? (
          <p className="text-sm text-slate-400">Chạm vào một ngày trên lịch để tạo sự kiện.</p>
        ) : (
          <div className="space-y-2.5">
            {monthEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm text-slate-900 truncate">{ev.title}</p>
                  {ev.note && <p className="text-xs text-slate-500 truncate mt-0.5">{ev.note}</p>}
                  {(ev.createdByName || ev.updatedByName) && (
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {ev.createdByName ? `Tạo: ${ev.createdByName}` : ""}
                      {ev.updatedByName ? ` · Sửa: ${ev.updatedByName}` : ""}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2.5 py-1 rounded-xl bg-brand-50 text-brand-700 text-xs font-bold">
                    {ev.date.split("-").reverse().join("/")}
                  </span>
                  <ActionMenu
                    onEdit={() => startEditEvent(ev)}
                    onDelete={() => setConfirmDeleteEvent(ev)}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Popup tạo & xem sự kiện khi click vào ngày */}
      {showEventModal && (
        <div
          onClick={() => setShowEventModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-3.5">
              <div>
                <p className="text-xs font-bold text-brand-600 uppercase">
                  {getWeekdayNameVi(selectedDate)}
                </p>
                <h4 className="text-lg font-bold text-slate-900 mt-0.5">
                  Dương: {String(selectedDate.getDate()).padStart(2, "0")}/
                  {String(selectedDate.getMonth() + 1).padStart(2, "0")}/{selectedDate.getFullYear()}
                </h4>
                <p className="text-sm font-semibold text-lunar-600 mt-0.5">
                  Âm: {String(selectedLunar.lunarDay).padStart(2, "0")}/
                  {String(selectedLunar.lunarMonth).padStart(2, "0")}/{selectedLunar.lunarYear}
                  {selectedLunar.isLeap ? " (Nhuận)" : ""}
                </p>
              </div>
              <button
                onClick={() => setShowEventModal(false)}
                className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
                aria-label="Đóng"
              >
                <i className="fi fi-rr-cross-small text-xl" />
              </button>
            </div>

            {(selectedLunar.solarHoliday || selectedLunar.lunarHoliday) && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-100 text-amber-800 text-xs font-semibold flex items-center gap-2">
                <i className="fi fi-sr-star text-amber-500" />
                <span>{selectedLunar.lunarHoliday || selectedLunar.solarHoliday}</span>
              </div>
            )}

            {/* Sự kiện hiện có của ngày */}
            {selectedDayEvents.length > 0 && (
              <div className="space-y-2">
                {selectedDayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-2xl bg-brand-50/70 border border-brand-100 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">{ev.title}</p>
                      {ev.note && <p className="text-xs text-slate-600 mt-0.5">{ev.note}</p>}
                      {(ev.createdByName || ev.updatedByName) && (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {ev.createdByName ? `Tạo: ${ev.createdByName}` : ""}
                          {ev.updatedByName ? ` · Sửa: ${ev.updatedByName}` : ""}
                        </p>
                      )}
                    </div>
                    <ActionMenu
                      onEdit={() => startEditEvent(ev)}
                      onDelete={() => setConfirmDeleteEvent(ev)}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Form tạo / sửa sự kiện */}
            <form onSubmit={handleAddOrUpdateEvent} className="space-y-3 pt-1">
              {editingEventId && (
                <div className="flex items-center justify-between text-xs font-semibold text-brand-700">
                  <span>Đang sửa sự kiện</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEventId(null);
                      setEventTitle("");
                      setEventNote("");
                    }}
                    className="text-slate-500 hover:text-slate-800"
                  >
                    Hủy sửa
                  </button>
                </div>
              )}
              <input
                type="text"
                required
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Tên sự kiện..."
                className="app-input"
                autoFocus
              />
              <input
                type="text"
                value={eventNote}
                onChange={(e) => setEventNote(e.target.value)}
                placeholder="Ghi chú (tùy chọn)"
                className="app-input"
              />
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
          </div>
        </div>
      )}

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
