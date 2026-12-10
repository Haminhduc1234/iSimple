"use client";

import React, { useRef } from "react";

interface DateInputProps {
  value: string; // YYYY-MM-DD hoặc ""
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  id?: string;
  "aria-label"?: string;
}

function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  if (!y || !m || !d) return isoDate;
  return `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
}

export default function DateInput({
  value,
  onChange,
  required = false,
  disabled = false,
  placeholder = "DD/MM/YYYY",
  className = "",
  id,
  "aria-label": ariaLabel,
}: DateInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const displayValue = formatDisplayDate(value);

  const handleContainerClick = () => {
    if (disabled || !inputRef.current) return;
    try {
      const el = inputRef.current as HTMLInputElement & { showPicker?: () => void };
      if (typeof el.showPicker === "function") {
        el.showPicker();
      } else {
        el.focus();
      }
    } catch {
      inputRef.current.focus();
    }
  };

  return (
    <div
      onClick={handleContainerClick}
      className={`relative app-input !flex items-center justify-center !px-8 cursor-pointer select-none ${
        disabled ? "opacity-60 cursor-not-allowed" : ""
      } ${className}`}
    >
      <span
        className={`truncate text-center leading-normal ${
          displayValue ? "text-slate-900 font-medium" : "text-slate-400"
        }`}
      >
        {displayValue || placeholder}
      </span>
      <i className="fi fi-rr-calendar text-slate-400 text-sm pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
      <input
        ref={inputRef}
        id={id}
        type="date"
        required={required}
        disabled={disabled}
        value={value}
        aria-label={ariaLabel || placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
      />
    </div>
  );
}
