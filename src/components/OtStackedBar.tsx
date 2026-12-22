"use client";

import React from "react";
import { useTheme } from "@/context/ThemeContext";
import { AppTheme } from "@/types";

function getOtPalette(theme: AppTheme) {
  if (theme === "christmas") {
    return {
      weekdayBar: "bg-emerald-700",
      weekdayText: "text-emerald-800",
      dayOffBar: "bg-red-600",
      dayOffDot: "bg-red-300",
      dayOffText: "text-red-700",
      bonusBar: "bg-amber-500",
      bonusText: "text-amber-700",
    };
  }
  if (theme === "tet") {
    return {
      weekdayBar: "bg-red-600",
      weekdayText: "text-red-700",
      dayOffBar: "bg-amber-500",
      dayOffDot: "bg-amber-300",
      dayOffText: "text-amber-700",
      bonusBar: "bg-emerald-600",
      bonusText: "text-emerald-700",
    };
  }
  return {
    weekdayBar: "bg-emerald-500",
    weekdayText: "text-emerald-700",
    dayOffBar: "bg-amber-500",
    dayOffDot: "bg-amber-300",
    dayOffText: "text-amber-700",
    bonusBar: "bg-violet-500",
    bonusText: "text-violet-700",
  };
}

interface OtStackedBarProps {
  rawHours: number;
  effectiveHours: number;
  maxHours: number;
  isDayOff: boolean;
  heightClass?: string;
  barClassName?: string;
}

/**
 * Formats the hover tooltip for an OT chart day column.
 */
export function formatOtTooltip(
  day: number,
  month: number,
  rawHours: number,
  effectiveHours: number,
  isDayOff: boolean
): string {
  if (rawHours <= 0) {
    return `Ngày ${day}/${month}${isDayOff ? " (Nghỉ)" : ""}`;
  }
  const bonusHours = Math.round((effectiveHours - rawHours) * 100) / 100;
  if (bonusHours > 0) {
    return `Ngày ${day}/${month}: ${effectiveHours}h OT (${rawHours}h + ${bonusHours}h bonus)`;
  }
  return `Ngày ${day}/${month}: ${rawHours}h OT`;
}

/**
 * Renders the color legend for the OT chart (weekday, day off, and >=2h bonus).
 */
export function OtChartLegend({ className = "" }: { className?: string }) {
  const { theme } = useTheme();
  const palette = getOtPalette(theme);
  return (
    <div className={`flex flex-wrap items-center gap-3 text-[11px] font-semibold ${className}`}>
      <span className={`flex items-center gap-1 ${palette.weekdayText}`}>
        <span className={`w-2.5 h-2.5 rounded-full ${palette.weekdayBar}`} />
        Ngày thường
      </span>
      <span className={`flex items-center gap-1 ${palette.dayOffText}`}>
        <span className={`w-2.5 h-2.5 rounded-full ${palette.dayOffBar}`} />
        Ngày nghỉ
      </span>
      <span className={`flex items-center gap-1 ${palette.bonusText}`}>
        <span className={`w-2.5 h-2.5 rounded-full ${palette.bonusBar}`} />
        Bonus
      </span>
    </div>
  );
}

/**
 * Renders a stacked OT bar showing original OT hours at the bottom and bonus hours on top.
 */
export default function OtStackedBar({
  rawHours,
  effectiveHours,
  maxHours,
  isDayOff,
  heightClass = "h-24",
  barClassName = "",
}: OtStackedBarProps) {
  const { theme } = useTheme();
  const palette = getOtPalette(theme);
  const bonusHours = Math.max(0, effectiveHours - rawHours);
  const heightPct =
    rawHours <= 0 ? 0 : Math.max(14, Math.round((effectiveHours / maxHours) * 100));
  const rawPct = effectiveHours > 0 ? (rawHours / effectiveHours) * 100 : 100;
  const bonusPct = effectiveHours > 0 ? (bonusHours / effectiveHours) * 100 : 0;
  const baseColorClass = isDayOff ? palette.dayOffBar : palette.weekdayBar;

  return (
    <div className={`w-full ${heightClass} flex items-end justify-center border-b border-slate-200 pb-0.5`}>
      {rawHours > 0 ? (
        <div
          className={`w-5 sm:w-6 rounded-t-xl overflow-hidden flex flex-col-reverse ${barClassName}`}
          style={{ height: `${heightPct}%` }}
        >
          <div className={`w-full ${baseColorClass}`} style={{ height: `${rawPct}%` }} />
          {bonusHours > 0 && (
            <div className={`w-full ${palette.bonusBar} min-h-[3px]`} style={{ height: `${bonusPct}%` }} />
          )}
        </div>
      ) : (
        <div className={`w-4 h-1 rounded-full ${isDayOff ? palette.dayOffDot : "bg-slate-200"}`} />
      )}
    </div>
  );
}
