"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Modal from "./Modal";
import DateInput from "./DateInput";
import { useAuth } from "@/context/AuthContext";
import { toISODateString } from "@/lib/format";
import {
  EVN_REGION_INFO,
  EvnRegion,
  VIETNAM_POWER_PROVINCES,
  detectEvnFromCustomerCode,
  findProvinceUnit,
  normalizeVietnamese,
} from "@/lib/vietnam-power-units";

export const POWER_PROVINCE_KEY = "isimple_power_province";
export const POWER_UNIT_KEY = "isimple_power_selected_unit";
export const POWER_AREA_QUERY_KEY = "isimple_power_area_query";
export const POWER_CUSTOMER_CODE_KEY = "isimple_power_customer_code";

interface PowerOutageItem {
  id: string;
  unitName: string;
  date: string;
  startTime: string;
  endTime: string;
  area: string;
  reason: string;
  status?: string;
}

interface PowerOutageResponse {
  ok: boolean;
  province: string;
  provinceName: string;
  mergedFrom: string[];
  date: string;
  evnRegion: EvnRegion;
  evnLabel: string;
  portalUrl: string;
  available: boolean;
  items: PowerOutageItem[];
  message: string;
  cached: boolean;
  updatedAt: number;
  error?: string;
}

interface PowerOutageModalProps {
  open: boolean;
  onClose: () => void;
}

export default function PowerOutageModal({ open, onClose }: PowerOutageModalProps) {
  const { user, getIdToken } = useAuth();
  const isAdminOrSuper = user?.role === "admin" || user?.role === "super_admin";

  const todayISO = useMemo(() => toISODateString(new Date()), []);
  const tomorrowISO = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toISODateString(d);
  }, []);

  const [provinceCode, setProvinceCode] = useState("ninh-binh");
  const [dateISO, setDateISO] = useState(todayISO);
  const [selectedUnit, setSelectedUnit] = useState("Điện lực Yên Khánh");
  const [areaQuery, setAreaQuery] = useState("Khánh Hội");
  const [customerCode, setCustomerCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [defaultStatusMsg, setDefaultStatusMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [data, setData] = useState<PowerOutageResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!open) return;
    setDefaultStatusMsg(null);
    try {
      const savedAreaQuery = localStorage.getItem(POWER_AREA_QUERY_KEY);
      if (savedAreaQuery === null) {
        setAreaQuery("Khánh Hội");
        localStorage.setItem(POWER_AREA_QUERY_KEY, "Khánh Hội");
      } else {
        setAreaQuery(savedAreaQuery);
      }
      const savedCode = localStorage.getItem(POWER_CUSTOMER_CODE_KEY);
      setCustomerCode(savedCode || "");
    } catch {
      // ignore storage errors
    }
  }, [open]);

  const handleSaveGlobalDefaults = async () => {
    setSavingDefaults(true);
    setDefaultStatusMsg(null);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/power-outage/defaults", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          provinceCode,
          selectedUnit,
          areaQuery,
          customerCode,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !json.ok) {
        setDefaultStatusMsg({ ok: false, text: json.error || "Không thể lưu mặc định." });
        return;
      }
      try {
        localStorage.setItem(POWER_PROVINCE_KEY, provinceCode);
        localStorage.setItem(POWER_UNIT_KEY, selectedUnit);
        if (areaQuery.trim()) localStorage.setItem(POWER_AREA_QUERY_KEY, areaQuery.trim());
        else localStorage.removeItem(POWER_AREA_QUERY_KEY);
        if (customerCode.trim()) localStorage.setItem(POWER_CUSTOMER_CODE_KEY, customerCode.trim());
        else localStorage.removeItem(POWER_CUSTOMER_CODE_KEY);
      } catch {
        // ignore storage errors
      }
      setDefaultStatusMsg({
        ok: true,
        text: json.message || "Đã lưu mặc định cho mọi thiết bị.",
      });
    } catch {
      setDefaultStatusMsg({ ok: false, text: "Lỗi kết nối khi lưu cấu hình." });
    } finally {
      setSavingDefaults(false);
    }
  };

  const fetchOutages = useCallback(
    async (targetProvince: string, targetDate: string, refresh = false) => {
      setLoading(true);
      setErrorMsg("");
      try {
        const useYenKhanhShortcut =
          targetProvince === "ninh-binh" &&
          normalizeVietnamese(selectedUnit).includes("yen khanh");
        const madviParam = useYenKhanhShortcut
          ? "&madvi=PNYK00&unitName=" + encodeURIComponent("Điện lực Yên Khánh")
          : "";
        const res = await fetch(
          `/api/power-outage?province=${encodeURIComponent(targetProvince)}&date=${encodeURIComponent(targetDate)}${madviParam}${refresh ? "&refresh=1" : ""}`,
          { cache: "no-store" }
        );
        const json = (await res.json()) as PowerOutageResponse;
        if (!res.ok || !json.ok) {
          setErrorMsg(json.error || "Không thể tra cứu lịch cắt điện lúc này.");
          setData(null);
          return;
        }
        setData(json);
      } catch {
        setErrorMsg("Lỗi kết nối khi tra cứu lịch cắt điện.");
        setData(null);
      } finally {
        setLoading(false);
      }
    },
    [selectedUnit]
  );

  useEffect(() => {
    if (!open) return;
    void fetchOutages(provinceCode, dateISO, false);
  }, [open, provinceCode, dateISO, fetchOutages]);

  const currentUnit = useMemo(() => findProvinceUnit(provinceCode), [provinceCode]);
  const detectedRegion = useMemo(
    () => detectEvnFromCustomerCode(customerCode),
    [customerCode]
  );

  const groupedProvinces = useMemo(() => {
    const groups: Array<{ region: EvnRegion; label: string; items: typeof VIETNAM_POWER_PROVINCES }> = [
      { region: "EVNHANOI", label: "EVNHANOI — Hà Nội", items: [] },
      { region: "EVNNPC", label: "EVNNPC — Miền Bắc", items: [] },
      { region: "EVNCPC", label: "EVNCPC — Miền Trung & Tây Nguyên", items: [] },
      { region: "EVNSPC", label: "EVNSPC — Miền Nam", items: [] },
      { region: "EVNHCMC", label: "EVNHCMC — TP. Hồ Chí Minh", items: [] },
    ];
    for (const p of VIETNAM_POWER_PROVINCES) {
      groups.find((g) => g.region === p.evnRegion)?.items.push(p);
    }
    return groups;
  }, []);

  const unitOptions = useMemo(() => {
    const items = data?.items || [];
    const seen = new Set<string>();
    const list: string[] = [];
    const addName = (raw?: string) => {
      const name = raw?.trim();
      if (name && name !== "all" && !seen.has(name)) {
        seen.add(name);
        list.push(name);
      }
    };
    for (const item of items) {
      addName(item.unitName);
    }
    if (selectedUnit && selectedUnit !== "all") {
      addName(selectedUnit);
    }
    return list.sort((a, b) => a.localeCompare(b, "vi"));
  }, [data?.items, selectedUnit]);

  const filteredItems = useMemo(() => {
    const items = data?.items || [];
    const q = normalizeVietnamese(areaQuery);
    return items.filter((item) => {
      if (selectedUnit !== "all" && item.unitName !== selectedUnit) return false;
      if (!q) return true;
      const hay = normalizeVietnamese(`${item.area} ${item.unitName} ${item.reason}`);
      return hay.includes(q);
    });
  }, [data?.items, selectedUnit, areaQuery]);

  const activePortalUrl =
    (detectedRegion ? EVN_REGION_INFO[detectedRegion].portalUrl : null) ||
    data?.portalUrl ||
    (currentUnit ? EVN_REGION_INFO[currentUnit.evnRegion].portalUrl : "https://cskh.npc.com.vn");

  const activeEvnLabel = detectedRegion
    ? EVN_REGION_INFO[detectedRegion].label
    : data?.evnLabel || (currentUnit ? EVN_REGION_INFO[currentUnit.evnRegion].label : "EVN");

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Lịch cắt điện — Điện lực Yên Khánh"
      icon="fi-rr-bolt"
      iconClassName="text-amber-600"
      bodyClassName="space-y-3.5"
      headerActions={
        <button
          type="button"
          disabled={loading}
          onClick={() => void fetchOutages(provinceCode, dateISO, true)}
          className="h-9 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1 disabled:opacity-50 transition-colors"
          title="Làm mới dữ liệu (bỏ cache)"
        >
          <i className={`fi ${loading ? "fi-rr-spinner animate-spin" : "fi-rr-refresh"} text-xs`} />
          <span className="hidden sm:inline">Làm mới</span>
        </button>
      }
    >
      {/* Ngày tra cứu + lọc xã/phường/tuyến đường */}
      <div className="grid grid-cols-1 sm:grid-cols-2 sm:items-end gap-3">
        <div className="min-w-0">
          <div className="min-h-[22px] flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-slate-600">Ngày tra cứu</label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDateISO(todayISO)}
                className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold transition-colors ${
                  dateISO === todayISO
                    ? "app-theme-chip-active"
                    : "border-transparent bg-slate-100 text-slate-500 hover:bg-slate-200"
                }`}
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => setDateISO(tomorrowISO)}
                className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold transition-colors ${
                  dateISO === tomorrowISO
                    ? "app-theme-chip-active"
                    : "border-transparent bg-slate-100 text-slate-500 hover:bg-slate-200"
                }`}
              >
                Ngày mai
              </button>
            </div>
          </div>
          <DateInput value={dateISO} onChange={setDateISO} aria-label="Ngày tra cứu lịch cắt điện" />
        </div>

        <div className="min-w-0">
          <label className="min-h-[22px] flex items-center text-xs font-semibold text-slate-600 mb-1.5">
            Tìm xã / phường / tuyến đường
          </label>
          <input
            type="text"
            value={areaQuery}
            onChange={(e) => {
              const next = e.target.value;
              setAreaQuery(next);
              try {
                localStorage.setItem(POWER_AREA_QUERY_KEY, next);
              } catch {
                // ignore storage errors
              }
            }}
            placeholder="VD: Khánh Hội, Yên Khánh..."
            className="app-input !min-h-[42px] !py-2 text-xs sm:text-sm"
          />
        </div>
      </div>

      {/* Mã khách hàng EVN tùy chọn */}
      <div className="min-w-0">
        <label className="block text-xs font-semibold text-slate-600 mb-1.5">
          Mã KH EVN (tùy chọn)
        </label>
        <input
          type="text"
          value={customerCode}
          onChange={(e) => {
            const val = e.target.value.toUpperCase().replace(/\s+/g, "");
            setCustomerCode(val);
            try {
              if (val) localStorage.setItem(POWER_CUSTOMER_CODE_KEY, val);
              else localStorage.removeItem(POWER_CUSTOMER_CODE_KEY);
            } catch {
              // ignore storage errors
            }
          }}
          placeholder="VD: PA..., PC..., PE..."
          className="app-input !min-h-[40px] !py-2 text-xs sm:text-sm uppercase"
        />
        {detectedRegion && (
          <p className="text-[10px] text-emerald-700 font-medium mt-1">
            Tự nhận diện: {EVN_REGION_INFO[detectedRegion].label}
          </p>
        )}
      </div>

      {/* Kết quả tra cứu */}
      {loading ? (
        <div className="space-y-2 py-2 animate-pulse">
          <div className="h-16 rounded-2xl bg-slate-100" />
          <div className="h-16 rounded-2xl bg-slate-100" />
          <div className="h-16 rounded-2xl bg-slate-100" />
        </div>
      ) : errorMsg ? (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-700">
          {errorMsg}
        </div>
      ) : data && filteredItems.length > 0 ? (
        <div className="space-y-2 max-h-[45vh] overflow-y-auto pr-0.5">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-bold tabular-nums">
                  <i className="fi fi-rr-clock text-[10px]" />
                  {item.startTime && item.endTime
                    ? `${item.startTime} – ${item.endTime}`
                    : item.startTime || "Theo thông báo"}
                </span>
                <span className="text-[11px] font-semibold text-slate-500">
                  {item.unitName}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                {item.area}
              </p>
              {item.reason && (
                <p className="text-[11px] text-slate-500 leading-snug">
                  Lý do: {item.reason}
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="p-5 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2.5">
          <i className="fi fi-rr-bolt text-2xl text-amber-500 block" />
          <p className="text-xs sm:text-sm font-medium text-slate-600">
            {areaQuery.trim() || selectedUnit !== "all"
              ? `Không tìm thấy lịch cắt điện khớp bộ lọc đã chọn.`
              : data?.message || "Chưa có dữ liệu lịch cắt điện cho ngày này."}
          </p>
          <a
            href={activePortalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl app-theme-btn text-white text-xs font-bold shadow-sm hover:opacity-95 active:scale-95 transition-all"
          >
            <span>Mở cổng EVN chính thức</span>
            <i className="fi fi-rr-arrow-up-right-from-square text-[11px]" />
          </a>
        </div>
      )}
    </Modal>
  );
}
