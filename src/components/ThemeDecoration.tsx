"use client";

import React from "react";
import { useTheme } from "@/context/ThemeContext";
import { FirecrackerClusterIcon } from "./TetIcons";

const PARTICLES = [
  { left: "6%", delay: "0s", duration: "11s", size: "13px" },
  { left: "16%", delay: "2.4s", duration: "13s", size: "10px" },
  { left: "27%", delay: "1.1s", duration: "10s", size: "14px" },
  { left: "39%", delay: "4.2s", duration: "12.5s", size: "11px" },
  { left: "51%", delay: "0.7s", duration: "14s", size: "12px" },
  { left: "63%", delay: "3.1s", duration: "11.5s", size: "15px" },
  { left: "74%", delay: "1.8s", duration: "13.5s", size: "10px" },
  { left: "85%", delay: "5s", duration: "12s", size: "13px" },
  { left: "93%", delay: "2.9s", duration: "10.5s", size: "11px" },
];

export default function ThemeDecoration() {
  const { theme } = useTheme();

  if (theme === "default") return null;

  const isChristmas = theme === "christmas";
  const symbol = isChristmas ? "❄" : "🌸";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] overflow-hidden select-none"
    >
      {/* Hiệu ứng rơi nhẹ nhàng theo chủ đề */}
      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className={`absolute -top-8 animate-theme-fall ${
            isChristmas
              ? "text-sky-400/55 drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]"
              : idx % 2 === 0
                ? "text-amber-400/65"
                : "text-rose-400/50"
          }`}
          style={{
            left: p.left,
            animationDelay: p.delay,
            animationDuration: p.duration,
            fontSize: p.size,
          }}
        >
          {symbol}
        </span>
      ))}

      {/* Họa tiết góc trang trí nhẹ ở viền trên */}
      <div
        className={`absolute top-0 left-0 right-0 h-1 ${
          isChristmas
            ? "bg-gradient-to-r from-emerald-600 via-red-500 to-emerald-600 opacity-80"
            : "bg-gradient-to-r from-red-600 via-amber-400 to-red-600 opacity-85"
        }`}
      />

      {/* Icon góc mờ tinh tế theo mùa */}
      {isChristmas ? (
        <>
          <span className="hidden sm:block absolute bottom-4 left-4 text-4xl opacity-20">
            🎄
          </span>
          <span className="hidden sm:block absolute bottom-4 right-4 text-4xl opacity-20">
            🎁
          </span>
        </>
      ) : (
        <>
          <span className="hidden sm:block absolute bottom-4 left-4 opacity-25">
            <FirecrackerClusterIcon className="w-12 h-14" />
          </span>
          <span className="hidden sm:block absolute bottom-4 right-4 text-4xl opacity-25">
            🌸
          </span>
        </>
      )}
    </div>
  );
}
