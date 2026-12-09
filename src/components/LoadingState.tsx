import React from "react";

interface LoadingStateProps {
  label?: string;
  compact?: boolean;
}

export default function LoadingState({
  label = "Đang tải dữ liệu...",
  compact = false,
}: LoadingStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2.5 text-slate-400 ${
        compact ? "py-6" : "py-10"
      }`}
    >
      <div className="relative w-8 h-8 flex items-center justify-center">
        <span className="absolute inset-0 rounded-full border-2 border-slate-200" />
        <span className="absolute inset-0 rounded-full border-2 border-transparent border-t-brand-600 animate-spin" />
      </div>
      <span className="text-xs font-medium text-slate-500">{label}</span>
    </div>
  );
}
