"use client";

import React, { useEffect, useMemo, useState } from "react";
import { toISODateString } from "@/lib/format";
import { normalizeVietnamese } from "@/lib/vietnam-power-units";
import PowerOutageModal, { POWER_AREA_QUERY_KEY } from "./PowerOutageModal";

interface PowerOutageItem {
  id: string;
  unitName: string;
  date: string;
  startTime: string;
  endTime: string;
  area: string;
  reason: string;
}

interface PowerOutageResponse {
  ok: boolean;
  available: boolean;
  provinceName: string;
  items: PowerOutageItem[];
}

function isOutageStillUpcoming(item: PowerOutageItem, todayISO: string): boolean {
  // Giữ lại toàn bộ lịch của ngày hôm nay và các ngày sắp tới (kể cả lịch đã qua giờ trong hôm nay)
  return item.date >= todayISO;
}

function formatDayLabel(dateISO: string, todayISO: string, tomorrowISO: string): string {
  if (dateISO === todayISO) return "Hôm nay";
  if (dateISO === tomorrowISO) return "Ngày mai";
  return dateISO.split("-").slice(1).reverse().join("/");
}

export default function PowerOutageAlert() {
  const [modalOpen, setModalOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [alertInfo, setAlertInfo] = useState<{
    count: number;
    areaLabel: string;
    items: PowerOutageItem[];
  } | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const upcomingDates = useMemo(() => {
    const list: string[] = [];
    const base = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      list.push(toISODateString(d));
    }
    return list;
  }, []);

  const todayISO = upcomingDates[0];
  const tomorrowISO = upcomingDates[1];

  useEffect(() => {
    let active = true;

    const loadAlerts = async () => {
      const province = "ninh-binh";
      const selectedUnit = "Điện lực Yên Khánh";
      let areaQuery = "Khánh Hội";

      try {
        const savedAreaQuery = localStorage.getItem(POWER_AREA_QUERY_KEY);
        if (savedAreaQuery === null) {
          localStorage.setItem(POWER_AREA_QUERY_KEY, "Khánh Hội");
        } else {
          areaQuery = savedAreaQuery;
        }
      } catch {
        // ignore storage errors
      }

      if (!active) return;

      const q = normalizeVietnamese(areaQuery);

      const filterUpcoming = (items: PowerOutageItem[]) =>
        items.filter((item) => {
          if (item.unitName !== selectedUnit) return false;
          if (q && !normalizeVietnamese(`${item.area} ${item.unitName} ${item.reason}`).includes(q)) {
            return false;
          }
          return isOutageStillUpcoming(item, todayISO);
        });

      const madviParam = "&madvi=PNYK00&unitName=" + encodeURIComponent("Điện lực Yên Khánh");

      const responses = await Promise.all(
        upcomingDates.map((dateISO) =>
          fetch(
            `/api/power-outage?province=${encodeURIComponent(province)}&date=${dateISO}${madviParam}`
          )
            .then((r) => r.json() as Promise<PowerOutageResponse>)
            .catch(() => null)
        )
      );

      if (!active) return;
      const seen = new Set<string>();
      const upcomingItems: PowerOutageItem[] = [];

      for (const res of responses) {
        if (!res?.ok || !res.available) continue;
        for (const item of filterUpcoming(res.items || [])) {
          const key = `${item.unitName}|${item.date}|${item.startTime}|${item.endTime}|${normalizeVietnamese(item.area)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          upcomingItems.push(item);
        }
      }

      if (upcomingItems.length === 0) {
        setAlertInfo(null);
        return;
      }

      upcomingItems.sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.startTime.localeCompare(b.startTime) ||
          a.unitName.localeCompare(b.unitName)
      );

      const areaLabel = areaQuery.trim() || selectedUnit;

      setAlertInfo({
        count: upcomingItems.length,
        areaLabel,
        items: upcomingItems,
      });
    };

    void loadAlerts();

    return () => {
      active = false;
    };
  }, [upcomingDates, todayISO, refreshTick]);

  return (
    <>
      {alertInfo && (
        <div className="rounded-2xl bg-gradient-to-r from-amber-50 via-orange-50/90 to-amber-50 border border-amber-200/90 shadow-xs overflow-hidden">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="w-full text-left px-3.5 py-2.5 sm:px-4 flex items-center justify-between gap-2.5 hover:bg-amber-100/40 transition-colors"
            aria-expanded={expanded}
          >
            <p className="text-xs sm:text-sm font-extrabold text-amber-950 truncate">
              Cắt điện: {alertInfo.count} lịch ({alertInfo.areaLabel})
            </p>
            <i
              className={`fi fi-rr-angle-small-down text-lg text-amber-700 shrink-0 transition-transform duration-200 ${
                expanded ? "rotate-180" : ""
              }`}
            />
          </button>

          {expanded && (
            <div className="px-3.5 pb-3 sm:px-4 pt-2 border-t border-amber-200/70 space-y-2">
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                {alertInfo.items.map((item) => (
                  <div
                    key={`${item.id}-${item.date}-${item.startTime}`}
                    className="p-2.5 rounded-xl bg-white/80 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-amber-800 tabular-nums">
                        {formatDayLabel(item.date, todayISO, tomorrowISO)}
                        {item.startTime
                          ? ` · ${item.startTime}${item.endTime ? `–${item.endTime}` : ""}`
                          : ""}
                      </span>
                      <span className="text-slate-500 truncate">{item.unitName}</span>
                    </div>
                    <p className="text-xs font-semibold text-slate-800 leading-snug">
                      {item.area}
                    </p>
                    {item.reason && (
                      <p className="text-[11px] text-slate-500 leading-snug">{item.reason}</p>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="w-full py-1.5 rounded-xl bg-amber-100/80 hover:bg-amber-200/80 text-amber-900 text-xs font-bold transition-colors"
              >
                Mở tra cứu chi tiết
              </button>
            </div>
          )}
        </div>
      )}

      <PowerOutageModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setRefreshTick((t) => t + 1);
        }}
      />
    </>
  );
}
