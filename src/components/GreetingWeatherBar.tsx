"use client";

import React, { useEffect, useState } from "react";
import Modal from "./Modal";
import PowerOutageModal from "./PowerOutageModal";

const WEATHER_CACHE_KEY = "isimple_weather_cache_v3";
const WEATHER_TTL_MS = 15 * 60 * 1000;

interface DailyForecastItem {
  date: string; // YYYY-MM-DD
  code: number;
  min: number;
  max: number;
  rainProb: number;
}

interface HourlyForecastItem {
  hour: number; // 0..23
  temp: number;
  code: number;
  rainProb: number;
}

interface WeatherData {
  temp: number;
  code: number;
  daily: DailyForecastItem[];
  hourly: HourlyForecastItem[];
  updatedAt: number;
}

function getGreetingInfo(hour: number) {
  if (hour >= 5 && hour < 11) {
    return { text: "Chào buổi sáng", icon: "☀️" };
  }
  if (hour >= 11 && hour < 14) {
    return { text: "Chào buổi trưa", icon: "🌤️" };
  }
  if (hour >= 14 && hour < 18) {
    return { text: "Chào buổi chiều", icon: "⛅" };
  }
  if (hour >= 18 && hour < 22) {
    return { text: "Chào buổi tối", icon: "🌙" };
  }
  return { text: "Khuya rồi đấy", icon: "✨" };
}

function describeWeatherCode(code: number): { emoji: string; label: string } {
  if (code === 0) return { emoji: "☀️", label: "Trời quang" };
  if (code === 1 || code === 2) return { emoji: "⛅", label: "Ít mây" };
  if (code === 3) return { emoji: "☁️", label: "Nhiều mây" };
  if (code === 45 || code === 48) return { emoji: "🌫️", label: "Sương mù" };
  if (code >= 51 && code <= 57) return { emoji: "🌦️", label: "Mưa phùn" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { emoji: "🌧️", label: "Có mưa" };
  }
  if (code >= 71 && code <= 77) return { emoji: "❄️", label: "Tuyết rơi" };
  if (code >= 95) return { emoji: "⛈️", label: "Có dông" };
  return { emoji: "🌡️", label: "Ổn định" };
}

function formatForecastDayLabel(dateStr: string, index: number): string {
  if (index === 0) return "Hôm nay";
  if (index === 1) return "Ngày mai";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const days = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
  return days[dt.getDay()] || dateStr;
}

function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const midX = (p0.x + p1.x) / 2;
    d += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

function getTemperaturePalette(temp: number) {
  if (temp <= 12) {
    return {
      label: "Rét buốt",
      stroke: "#1d4ed8",
      area: "#3b82f6",
      text: "#1e40af",
      badgeClass: "bg-blue-100 text-blue-800",
    };
  }
  if (temp <= 18) {
    return {
      label: "Lạnh",
      stroke: "#0284c7",
      area: "#38bdf8",
      text: "#0369a1",
      badgeClass: "bg-sky-100 text-sky-800",
    };
  }
  if (temp <= 24) {
    return {
      label: "Mát mẻ",
      stroke: "#0d9488",
      area: "#2dd4bf",
      text: "#0f766e",
      badgeClass: "bg-teal-100 text-teal-800",
    };
  }
  if (temp <= 29) {
    return {
      label: "Ấm áp",
      stroke: "#d97706",
      area: "#fbbf24",
      text: "#b45309",
      badgeClass: "bg-amber-100 text-amber-800",
    };
  }
  if (temp <= 34) {
    return {
      label: "Nóng",
      stroke: "#ea580c",
      area: "#fb923c",
      text: "#c2410c",
      badgeClass: "bg-orange-100 text-orange-800",
    };
  }
  return {
    label: "Nắng nóng",
    stroke: "#dc2626",
    area: "#f87171",
    text: "#b91c1c",
    badgeClass: "bg-rose-100 text-rose-800",
  };
}

function TodayWeatherChart({
  weather,
  minimal = false,
}: {
  weather: WeatherData;
  minimal?: boolean;
}) {
  const weatherInfo = describeWeatherCode(weather.code);
  const palette = getTemperaturePalette(weather.temp);
  const currentHour = new Date().getHours();
  const pointsData = weather.hourly.length > 0 ? weather.hourly : [];

  if (pointsData.length === 0) {
    return (
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-3xl leading-none">{weatherInfo.emoji}</span>
          <div>
            <p className="text-xs font-medium text-slate-500">Hôm nay · {palette.label}</p>
            <p className="text-sm font-bold text-slate-900">{weatherInfo.label}</p>
          </div>
        </div>
        <p className="text-2xl font-extrabold tabular-nums" style={{ color: palette.text }}>
          {weather.temp}°C
        </p>
      </div>
    );
  }

  const width = 320;
  const height = 124;
  const padLeft = 16;
  const padRight = 16;
  const padTop = 26;
  const padBottom = 22;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const temps = pointsData.map((p) => p.temp);
  const rawMin = Math.min(...temps);
  const rawMax = Math.max(...temps);
  const span = Math.max(2, rawMax - rawMin);
  const minT = rawMin - span * 0.14;
  const maxT = rawMax + span * 0.2;

  const getX = (idx: number) =>
    pointsData.length <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (pointsData.length - 1)) * plotW;
  const getY = (temp: number) =>
    padTop + (1 - (temp - minT) / (maxT - minT)) * plotH;

  const pts = pointsData.map((p, idx) => ({ x: getX(idx), y: getY(p.temp), ...p }));
  const linePath = buildSmoothPath(pts);
  const baseLineY = padTop + plotH;
  const areaPath = `${linePath} L ${pts[pts.length - 1].x} ${baseLineY} L ${pts[0].x} ${baseLineY} Z`;

  const activeIdx = Math.max(
    0,
    Math.min(
      pts.length - 1,
      pts.findIndex((p) => p.hour === currentHour)
    )
  );
  const activePt = pts[activeIdx] || pts[0];
  const labelHours = new Set([0, 4, 8, 12, 16, 20, 23]);

  return (
    <div
      className={
        minimal
          ? "w-full"
          : "p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2"
      }
    >
      {!minimal && (
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-base leading-none">{weatherInfo.emoji}</span>
            <span className="text-xs font-bold text-slate-800 truncate">
              Hôm nay · {weatherInfo.label}
            </span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums shrink-0 ${palette.badgeClass}`}
          >
            {weather.temp}°C · {palette.label}
          </span>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block overflow-visible"
        aria-label="Biểu đồ nhiệt độ hôm nay"
      >
        <defs>
          <linearGradient id="todayTempAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.area} stopOpacity="0.34" />
            <stop offset="100%" stopColor={palette.area} stopOpacity="0.03" />
          </linearGradient>
        </defs>

        {/* Đường lưới ngang nhẹ */}
        {[0, 0.5, 1].map((r) => {
          const y = padTop + plotH * r;
          return (
            <line
              key={r}
              x1={padLeft}
              y1={y}
              x2={width - padRight}
              y2={y}
              stroke="#e2e8f0"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          );
        })}

        {/* Vùng nền nhiệt độ */}
        <path d={areaPath} fill="url(#todayTempAreaGrad)" className="animate-chart-area" />

        {/* Đường biểu đồ nhiệt độ mượt */}
        <path
          d={linePath}
          pathLength={1}
          fill="none"
          stroke={palette.stroke}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-chart-line"
        />

        {/* Đường gióng thẳng giờ hiện tại */}
        <line
          x1={activePt.x}
          y1={activePt.y}
          x2={activePt.x}
          y2={baseLineY}
          stroke={palette.stroke}
          strokeDasharray="3 3"
          strokeWidth="1.2"
          opacity="0.65"
          className="animate-chart-area"
        />

        {/* Các chấm & nhãn nhiệt độ theo mốc giờ */}
        {pts.map((p, idx) => {
          if (!labelHours.has(p.hour)) return null;
          const isCurrent = p.hour === currentHour;
          const ptPalette = getTemperaturePalette(p.temp);
          return (
            <g
              key={`mark-${p.hour}`}
              className="animate-chart-dot"
              style={{ animationDelay: `${140 + Math.round((idx / Math.max(1, pts.length - 1)) * 420)}ms` }}
            >
              <circle
                cx={p.x}
                cy={p.y}
                r={isCurrent ? "3.6" : "2.4"}
                fill={ptPalette.stroke}
                stroke="#ffffff"
                strokeWidth="1.2"
              />
              <text
                x={p.x}
                y={Math.max(10, p.y - 7)}
                textAnchor="middle"
                fontSize={isCurrent ? "10" : "9"}
                fontWeight={isCurrent ? "800" : "600"}
                fill={ptPalette.text}
              >
                {p.temp}°
              </text>
            </g>
          );
        })}

        {/* Điểm nổi bật giờ hiện tại (nếu không trùng mốc nhãn) */}
        {!labelHours.has(currentHour) && (
          <g className="animate-chart-dot" style={{ animationDelay: "380ms" }}>
            <circle
              cx={activePt.x}
              cy={activePt.y}
              r="5.5"
              fill={palette.stroke}
              fillOpacity="0.22"
            />
            <circle
              cx={activePt.x}
              cy={activePt.y}
              r="3.4"
              fill={palette.stroke}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            <text
              x={activePt.x}
              y={Math.max(10, activePt.y - 9)}
              textAnchor="middle"
              fontSize="10"
              fontWeight="800"
              fill={palette.text}
            >
              {activePt.temp}°
            </text>
          </g>
        )}

        {/* Nhãn giờ trục X */}
        {pts.map((p) => {
          if (!labelHours.has(p.hour)) return null;
          return (
            <text
              key={p.hour}
              x={p.x}
              y={height - 4}
              textAnchor="middle"
              fontSize="9"
              fontWeight={p.hour === currentHour ? "700" : "500"}
              fill={p.hour === currentHour ? palette.text : "#64748b"}
            >
              {String(p.hour).padStart(2, "0")}h
            </text>
          );
        })}
      </svg>
    </div>
  );
}

function useWeatherData() {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(false);

  useEffect(() => {
    let active = true;
    try {
      const raw = localStorage.getItem(WEATHER_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as WeatherData;
        if (
          typeof cached.temp === "number" &&
          typeof cached.code === "number" &&
          Array.isArray(cached.daily) &&
          Array.isArray(cached.hourly) &&
          Date.now() - cached.updatedAt < WEATHER_TTL_MS
        ) {
          setWeather(cached);
          return;
        }
      }
    } catch {
      // ignore invalid cache
    }

    if (typeof navigator === "undefined" || !navigator.geolocation) return;

    setLoadingWeather(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (!active) return;
        try {
          const lat = pos.coords.latitude.toFixed(4);
          const lon = pos.coords.longitude.toFixed(4);
          const res = await fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&hourly=temperature_2m,weather_code,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=6&timezone=auto`
          );
          if (!res.ok) return;
          const json = (await res.json()) as {
            current?: { temperature_2m?: number; weather_code?: number };
            hourly?: {
              time?: string[];
              temperature_2m?: number[];
              weather_code?: number[];
              precipitation_probability?: number[];
            };
            daily?: {
              time?: string[];
              weather_code?: number[];
              temperature_2m_max?: number[];
              temperature_2m_min?: number[];
              precipitation_probability_max?: number[];
            };
          };
          const temp = json.current?.temperature_2m;
          const code = json.current?.weather_code ?? 0;
          const dailyTimes = json.daily?.time || [];
          const todayPrefix = dailyTimes[0] || "";
          const daily: DailyForecastItem[] = dailyTimes.map((date, idx) => ({
            date,
            code: json.daily?.weather_code?.[idx] ?? 0,
            min: Math.round(json.daily?.temperature_2m_min?.[idx] ?? temp ?? 0),
            max: Math.round(json.daily?.temperature_2m_max?.[idx] ?? temp ?? 0),
            rainProb: Math.round(json.daily?.precipitation_probability_max?.[idx] ?? 0),
          }));

          const hourlyTimes = json.hourly?.time || [];
          const hourly: HourlyForecastItem[] = [];
          hourlyTimes.forEach((timeStr, idx) => {
            if (todayPrefix && !timeStr.startsWith(todayPrefix)) return;
            const hourPart = Number(timeStr.split("T")[1]?.slice(0, 2));
            if (Number.isNaN(hourPart)) return;
            hourly.push({
              hour: hourPart,
              temp: Math.round(json.hourly?.temperature_2m?.[idx] ?? temp ?? 0),
              code: json.hourly?.weather_code?.[idx] ?? 0,
              rainProb: Math.round(json.hourly?.precipitation_probability?.[idx] ?? 0),
            });
          });

          if (typeof temp === "number" && active) {
            const next: WeatherData = {
              temp: Math.round(temp),
              code,
              daily,
              hourly,
              updatedAt: Date.now(),
            };
            setWeather(next);
            try {
              localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(next));
            } catch {
              // ignore storage error
            }
          }
        } catch {
          // ignore network error
        } finally {
          if (active) setLoadingWeather(false);
        }
      },
      () => {
        if (active) setLoadingWeather(false);
      },
      { timeout: 6000, maximumAge: 10 * 60 * 1000 }
    );

    return () => {
      active = false;
    };
  }, []);

  return { weather, loadingWeather };
}

function ForecastModalContent({ weather }: { weather: WeatherData }) {
  return (
    <>
      <TodayWeatherChart weather={weather} />

      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 overflow-hidden bg-white">
        {weather.daily.map((item, idx) => {
          const info = describeWeatherCode(item.code);
          const shortDate = item.date.split("-").slice(1).reverse().join("/");
          return (
            <div
              key={item.date}
              className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm"
            >
              <div className="min-w-[82px]">
                <p className={`font-bold ${idx === 0 ? "text-brand-700" : "text-slate-800"}`}>
                  {formatForecastDayLabel(item.date, idx)}
                </p>
                <p className="text-[10px] text-slate-400 tabular-nums">{shortDate}</p>
              </div>

              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <span className="text-base leading-none">{info.emoji}</span>
                <span className="text-xs text-slate-600 truncate">{info.label}</span>
              </div>

              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                {item.rainProb > 0 && (
                  <span className="text-[10px] font-semibold text-sky-600 flex items-center gap-0.5">
                    <i className="fi fi-rr-raindrops text-[10px]" />
                    {item.rainProb}%
                  </span>
                )}
                <span className="text-xs font-bold text-slate-900">
                  <span className="text-slate-400 font-medium">{item.min}°</span>
                  <span className="text-slate-300 mx-0.5">/</span>
                  <span>{item.max}°</span>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function TodayWeatherCard() {
  const { weather, loadingWeather } = useWeatherData();
  const [showForecastModal, setShowForecastModal] = useState(false);
  const [showPowerModal, setShowPowerModal] = useState(false);

  if (loadingWeather) {
    return (
      <div className="app-card p-3.5 sm:p-4 animate-pulse">
        <div className="h-24 w-full rounded-xl bg-slate-100" />
      </div>
    );
  }

  if (!weather) return null;

  const palette = getTemperaturePalette(weather.temp);

  return (
    <>
      <button
        type="button"
        onClick={() => setShowForecastModal(true)}
        className="w-full text-left relative overflow-hidden app-card bg-gradient-to-br from-white via-white to-slate-50/70 p-3 sm:p-4 hover:shadow-md active:scale-[0.99] transition-all"
        title="Bấm để xem dự báo thời tiết 6 ngày tới"
      >
        {/* Các chi tiết hình học cách điệu đồng bộ với các card khác ở dashboard */}
        <div
          className="pointer-events-none absolute -right-10 -top-10 w-32 h-32 rounded-full opacity-15"
          style={{ backgroundColor: palette.area }}
        />
        <div
          className="pointer-events-none absolute -left-8 -bottom-10 w-28 h-28 rounded-full opacity-10"
          style={{ backgroundColor: palette.stroke }}
        />
        <div
          className="pointer-events-none absolute right-6 bottom-3 w-7 h-7 rounded-xl rotate-12 border opacity-30"
          style={{ borderColor: palette.stroke, backgroundColor: `${palette.area}22` }}
        />

        <div className="relative z-10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
              <i className="fi fi-rr-cloud-sun text-brand-600" />
              <span>Thời tiết</span>
            </h3>
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                setShowPowerModal(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  setShowPowerModal(true);
                }
              }}
              className="px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-700 text-[11px] font-bold flex items-center gap-1 active:scale-95 transition-all"
              title="Tra cứu lịch cắt điện theo 34 tỉnh/thành mới"
            >
              <i className="fi fi-rr-bolt text-[11px]" />
              <span>Cắt điện</span>
            </span>
          </div>
          <TodayWeatherChart weather={weather} minimal />
        </div>
      </button>

      <PowerOutageModal
        open={showPowerModal}
        onClose={() => setShowPowerModal(false)}
      />

      {showForecastModal && (
        <Modal
          open={showForecastModal}
          onClose={() => setShowForecastModal(false)}
          size="sm"
          title="Dự báo thời tiết"
          icon="fi-rr-cloud-sun"
          iconClassName="text-brand-600"
          bodyClassName="space-y-3"
        >
          <ForecastModalContent weather={weather} />
        </Modal>
      )}
    </>
  );
}

export function WeatherBadge() {
  const { weather, loadingWeather } = useWeatherData();
  const [showForecastModal, setShowForecastModal] = useState(false);

  const weatherInfo = weather ? describeWeatherCode(weather.code) : null;

  if (!weather || !weatherInfo) {
    return loadingWeather ? (
      <span
        aria-label="Đang tải thời tiết"
        className="px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-xs inline-flex items-center gap-1.5 animate-pulse"
      >
        <span className="w-3.5 h-3.5 rounded-full bg-white/40" />
        <span className="w-7 h-3 rounded-full bg-white/40" />
      </span>
    ) : null;
  }

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setShowForecastModal(true);
        }}
        className="px-2.5 py-1 rounded-full bg-white/20 hover:bg-white/30 active:scale-95 backdrop-blur-xs text-xs font-semibold flex items-center gap-1 transition-all"
        title="Bấm để xem dự báo thời tiết các ngày tới"
      >
        <span aria-hidden="true" className="text-sm leading-none">
          {weatherInfo.emoji}
        </span>
        <span className="tabular-nums leading-none">{weather.temp}°C</span>
      </button>

      {showForecastModal && (
        <div onClick={(e) => e.stopPropagation()}>
          <Modal
            open={showForecastModal}
            onClose={() => setShowForecastModal(false)}
            size="sm"
            title="Dự báo thời tiết"
            icon="fi-rr-cloud-sun"
            iconClassName="text-brand-600"
            bodyClassName="space-y-3"
          >
            <ForecastModalContent weather={weather} />
          </Modal>
        </div>
      )}
    </>
  );
}

export default function GreetingWeatherBar({
  displayName,
  variant = "card",
  showWeather = true,
}: {
  displayName?: string;
  variant?: "card" | "inline";
  showWeather?: boolean;
}) {
  const { weather, loadingWeather } = useWeatherData();
  const [showForecastModal, setShowForecastModal] = useState(false);

  const hour = new Date().getHours();
  const greeting = getGreetingInfo(hour);
  const shortName = displayName?.trim() || "";
  const weatherInfo = weather ? describeWeatherCode(weather.code) : null;

  const forecastModal =
    showForecastModal && weather ? (
      <div onClick={(e) => e.stopPropagation()}>
        <Modal
          open={showForecastModal}
          onClose={() => setShowForecastModal(false)}
          size="sm"
          title="Dự báo thời tiết"
          icon="fi-rr-cloud-sun"
          iconClassName="text-brand-600"
          bodyClassName="space-y-3"
        >
          <ForecastModalContent weather={weather} />
        </Modal>
      </div>
    ) : null;

  if (variant === "inline") {
    return (
      <>
        <div className="flex items-center justify-between gap-2.5">
          <p className="text-xs sm:text-sm font-extrabold text-white truncate leading-tight min-w-0">
            {greeting.text}
            {shortName ? `, ${shortName}!` : "!"}
          </p>

          {showWeather &&
            (weather && weatherInfo ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowForecastModal(true);
                }}
                className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/20 hover:bg-white/30 active:scale-95 backdrop-blur-xs transition-all"
                title="Bấm để xem dự báo thời tiết các ngày tới"
              >
                <span aria-hidden="true" className="text-base leading-none">
                  {weatherInfo.emoji}
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-white tabular-nums leading-none">
                  {weather.temp}°C
                </span>
              </button>
            ) : loadingWeather ? (
              <div
                aria-label="Đang tải thời tiết"
                className="shrink-0 px-2.5 py-1 rounded-xl bg-white/20 backdrop-blur-xs inline-flex items-center gap-1.5 animate-pulse"
              >
                <span className="w-4 h-4 rounded-full bg-white/40" />
                <span className="w-8 h-3.5 rounded-full bg-white/40" />
              </div>
            ) : null)}
        </div>
        {showWeather && forecastModal}
      </>
    );
  }

  return (
    <>
      <div className="app-card px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-3">
        <h2 className="text-sm sm:text-base font-extrabold text-slate-900 truncate min-w-0">
          {greeting.text}
          {shortName ? `, ${shortName}!` : "!"}
        </h2>

        {weather && weatherInfo ? (
          <button
            type="button"
            onClick={() => setShowForecastModal(true)}
            className="shrink-0 flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-2xl bg-slate-50 hover:bg-slate-100 active:scale-95 transition-all"
            title="Bấm để xem dự báo thời tiết các ngày tới"
          >
            <span aria-hidden="true" className="text-lg leading-none">
              {weatherInfo.emoji}
            </span>
            <div className="text-right leading-tight">
              <p className="text-sm sm:text-base font-extrabold text-slate-900 tabular-nums">
                {weather.temp}°C
              </p>
              <p className="hidden sm:block text-[10px] font-medium text-slate-500">
                {weatherInfo.label}
              </p>
            </div>
          </button>
        ) : loadingWeather ? (
          <div
            aria-label="Đang tải thời tiết"
            className="shrink-0 px-3 py-1.5 rounded-2xl bg-slate-100 inline-flex items-center gap-2 animate-pulse"
          >
            <span className="w-5 h-5 rounded-full bg-slate-200" />
            <div className="space-y-1">
              <span className="block w-9 h-3.5 rounded-full bg-slate-200" />
              <span className="hidden sm:block w-12 h-2.5 rounded-full bg-slate-200" />
            </div>
          </div>
        ) : null}
      </div>
      {forecastModal}
    </>
  );
}
