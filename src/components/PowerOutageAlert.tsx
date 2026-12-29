"use client";

import React, { useEffect, useMemo, useState } from "react";
import { toISODateString } from "@/lib/format";
import { findProvinceUnit, normalizeVietnamese } from "@/lib/vietnam-power-units";
import PowerOutageModal, {
  POWER_AREA_QUERY_KEY,
  POWER_PROVINCE_KEY,
  POWER_UNIT_KEY,
} from "./PowerOutageModal";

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

function parseOutageDateTime(dateISO: string, timeRaw: string): Date | null {
  const trimmed = timeRaw.trim();
  if (!trimmed) return null;

  // Hỗ trợ dạng đầy đủ "YYYY-MM-DD HH:mm(:ss)" nếu có
  const fullMatch = trimmed.match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/);
  if (fullMatch) {
    return new Date(
      Number(fullMatch[1]),
      Number(fullMatch[2]) - 1,
      Number(fullMatch[3]),
      Number(fullMatch[4]),
      Number(fullMatch[5]),
      0,
      0
    );
  }

  // Hỗ trợ "HH:mm" hoặc "HH:mm:ss" hoặc "HHhMM"
  const [y, m, d] = dateISO.split("-").map(Number);
  if (!y || !m || !d) return null;
  const match = trimmed.match(/(\d{1,2})[:hH](\d{2})/);
  if (!match) return null;
  return new Date(y, m - 1, d, Number(match[1]), Number(match[2]), 0, 0);
}

function isOutageStillUpcoming(item: PowerOutageItem, _now: Date, todayISO: string): boolean {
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
  const [alertInfo, setAlertInfo] = useState<{
    count: number;
    areaLabel: string;
    firstItem: PowerOutageItem;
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
      const now = new Date();

      const filterUpcoming = (items: PowerOutageItem[]) =>
        items.filter((item) => {
          if (item.unitName !== selectedUnit) return false;
          if (q && !normalizeVietnamese(`${item.area} ${item.unitName} ${item.reason}`).includes(q)) {
            return false;
          }
          return isOutageStillUpcoming(item, now, todayISO);
        });

      const useYenKhanhShortcut =
        province === "ninh-binh" &&
        normalizeVietnamese(selectedUnit).includes("yen khanh");
      const madviParam = useYenKhanhShortcut
        ? "&madvi=PNYK00&unitName=" + encodeURIComponent("Điện lực Yên Khánh")
        : "";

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
        firstItem: upcomingItems[0],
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
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="w-full text-left px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-2xl bg-gradient-to-r from-amber-50 via-orange-50/90 to-amber-50 border border-amber-200/90 hover:border-amber-300 shadow-xs active:scale-[0.99] transition-all flex items-center justify-between gap-2.5"
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-extrabold text-amber-950 truncate leading-snug">
              Cắt điện: {alertInfo.count} lịch ({alertInfo.areaLabel})
            </p>
            <p className="text-[11px] text-amber-800/90 truncate mt-0.5 tabular-nums">
              {formatDayLabel(alertInfo.firstItem.date, todayISO, tomorrowISO)}
              {alertInfo.firstItem.startTime
                ? ` · ${alertInfo.firstItem.startTime}${alertInfo.firstItem.endTime ? `–${alertInfo.firstItem.endTime}` : ""}`
                : ""}
            </p>
          </div>
          <i className="fi fi-rr-angle-small-right text-lg text-amber-700 shrink-0" />
        </button>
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
