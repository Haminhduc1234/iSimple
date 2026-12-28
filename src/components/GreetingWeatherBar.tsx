"use client";

import React, { useEffect, useState } from "react";
import Modal from "./Modal";

const WEATHER_CACHE_KEY = "isimple_weather_cache_v2";
const WEATHER_TTL_MS = 15 * 60 * 1000;

interface DailyForecastItem {
  date: string; // YYYY-MM-DD
  code: number;
  min: number;
  max: number;
  rainProb: number;
}

interface WeatherData {
  temp: number;
  code: number;
  daily: DailyForecastItem[];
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

export function WeatherBadge() {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [showForecastModal, setShowForecastModal] = useState(false);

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
            `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=6&timezone=auto`
          );
          if (!res.ok) return;
          const json = (await res.json()) as {
            current?: { temperature_2m?: number; weather_code?: number };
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
          const daily: DailyForecastItem[] = dailyTimes.map((date, idx) => ({
            date,
            code: json.daily?.weather_code?.[idx] ?? 0,
            min: Math.round(json.daily?.temperature_2m_min?.[idx] ?? temp ?? 0),
            max: Math.round(json.daily?.temperature_2m_max?.[idx] ?? temp ?? 0),
            rainProb: Math.round(json.daily?.precipitation_probability_max?.[idx] ?? 0),
          }));

          if (typeof temp === "number" && active) {
            const next: WeatherData = {
              temp: Math.round(temp),
              code,
              daily,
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

  const weatherInfo = weather ? describeWeatherCode(weather.code) : null;

  if (!weather || !weatherInfo) {
    return loadingWeather ? (
      <span className="px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-xs text-xs font-semibold flex items-center">
        <i className="fi fi-rr-spinner animate-spin text-[10px]" />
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
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-3xl leading-none">{weatherInfo.emoji}</span>
                <div>
                  <p className="text-xs font-medium text-slate-500">Hiện tại</p>
                  <p className="text-sm font-bold text-slate-900">{weatherInfo.label}</p>
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {weather.temp}°C
              </p>
            </div>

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
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [showForecastModal, setShowForecastModal] = useState(false);

  const hour = new Date().getHours();
  const greeting = getGreetingInfo(hour);
  const shortName = displayName?.trim() || "";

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
            `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=6&timezone=auto`
          );
          if (!res.ok) return;
          const json = (await res.json()) as {
            current?: { temperature_2m?: number; weather_code?: number };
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
          const daily: DailyForecastItem[] = dailyTimes.map((date, idx) => ({
            date,
            code: json.daily?.weather_code?.[idx] ?? 0,
            min: Math.round(json.daily?.temperature_2m_min?.[idx] ?? temp ?? 0),
            max: Math.round(json.daily?.temperature_2m_max?.[idx] ?? temp ?? 0),
            rainProb: Math.round(json.daily?.precipitation_probability_max?.[idx] ?? 0),
          }));

          if (typeof temp === "number" && active) {
            const next: WeatherData = {
              temp: Math.round(temp),
              code,
              daily,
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

  const weatherInfo = weather ? describeWeatherCode(weather.code) : null;

  const forecastModal = showForecastModal && weather ? (
    <div onClick={(e) => e.stopPropagation()}>
      <Modal
        open={showForecastModal && Boolean(weather)}
        onClose={() => setShowForecastModal(false)}
        size="sm"
        title="Dự báo thời tiết"
        icon="fi-rr-cloud-sun"
        iconClassName="text-brand-600"
        bodyClassName="space-y-3"
      >
        {weather && weatherInfo && (
          <>
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-3xl leading-none">{weatherInfo.emoji}</span>
                <div>
                  <p className="text-xs font-medium text-slate-500">Hiện tại</p>
                  <p className="text-sm font-bold text-slate-900">{weatherInfo.label}</p>
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {weather.temp}°C
              </p>
            </div>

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
        )}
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

          {showWeather && (weather && weatherInfo ? (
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
            <div className="shrink-0 px-2.5 py-1 rounded-xl bg-white/15 flex items-center gap-1 text-[10px] text-white/75">
              <i className="fi fi-rr-spinner animate-spin text-[10px]" />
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
          <div className="shrink-0 px-3 py-1.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center gap-1.5 text-[11px] text-slate-400">
            <i className="fi fi-rr-spinner animate-spin text-xs" />
            <span className="hidden sm:inline">Đang lấy nhiệt độ...</span>
          </div>
        ) : null}
      </div>
      {forecastModal}
    </>
  );
}
