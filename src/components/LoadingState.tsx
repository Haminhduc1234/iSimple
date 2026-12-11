import React from "react";

interface LoadingStateProps {
  label?: string;
  compact?: boolean;
  variant?: "list" | "chart" | "cards";
}

export default function LoadingState({
  label = "Đang tải dữ liệu...",
  compact = false,
  variant = "list",
}: LoadingStateProps) {
  if (variant === "cards") {
    return (
      <div
        role="status"
        aria-label={label}
        className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-pulse"
      >
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl bg-slate-100/80 flex items-center justify-between gap-3"
          >
            <div className="space-y-2 flex-1">
              <div className="h-3 w-28 rounded-full bg-slate-200/90" />
              <div className="h-5 w-36 rounded-full bg-slate-200" />
            </div>
            <div className="w-10 h-10 rounded-2xl bg-slate-200 shrink-0" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === "chart") {
    return (
      <div role="status" aria-label={label} className="space-y-3 py-2 animate-pulse">
        <div className="h-32 sm:h-36 w-full rounded-2xl bg-slate-100/90 flex items-end justify-between gap-2 px-4 pb-4 pt-6">
          {[42, 70, 55, 88, 62, 78, 48, 66].map((h, idx) => (
            <div
              key={idx}
              className="flex-1 rounded-t-xl bg-slate-200/90"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
        <div className="flex items-center justify-between px-2">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div key={idx} className="h-2.5 w-7 rounded-full bg-slate-200/80" />
          ))}
        </div>
      </div>
    );
  }

  const rows = compact ? [0, 1] : [0, 1, 2];

  return (
    <div
      role="status"
      aria-label={label}
      className={`space-y-2.5 animate-pulse ${compact ? "py-2" : "py-3"}`}
    >
      {rows.map((idx) => (
        <div
          key={idx}
          className="p-3 rounded-2xl bg-slate-100/80 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-slate-200 shrink-0" />
            <div className="space-y-2 flex-1 min-w-0">
              <div
                className={`h-3.5 rounded-full bg-slate-200 ${
                  idx === 0 ? "w-2/3" : idx === 1 ? "w-1/2" : "w-3/5"
                }`}
              />
              <div className="h-2.5 w-1/3 rounded-full bg-slate-200/80" />
            </div>
          </div>
          <div className="h-5 w-16 rounded-full bg-slate-200 shrink-0" />
        </div>
      ))}
    </div>
  );
}
