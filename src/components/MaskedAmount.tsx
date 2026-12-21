"use client";

import React from "react";

interface MaskedAmountProps {
  value: string;
  visible: boolean;
  className?: string;
  fixedDots?: number;
}

/**
 * Hiển thị số tiền hoặc dấu chấm ẩn.
 * Khi truyền `fixedDots`, số dấu chấm sẽ cố định để các ô tiền thẳng hàng và không lộ độ dài số tiền thật.
 */
export default function MaskedAmount({
  value,
  visible,
  className = "",
  fixedDots,
}: MaskedAmountProps) {
  if (typeof fixedDots === "number") {
    return (
      <span className={`inline-flex items-center max-w-full ${className}`}>
        {visible ? (
          <span className="truncate">{value}</span>
        ) : (
          <span
            aria-hidden="true"
            className="whitespace-nowrap tracking-[0.08em] select-none"
          >
            {"•".repeat(Math.max(1, fixedDots))}
          </span>
        )}
      </span>
    );
  }

  const dotCount = Math.max(4, value.replace(/\s/g, "").length);

  return (
    <span className={`relative inline-flex items-center max-w-full ${className}`}>
      <span
        className={`truncate ${visible ? "" : "invisible select-none"}`}
        aria-hidden={!visible}
      >
        {value}
      </span>
      {!visible && (
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-center overflow-hidden whitespace-nowrap tracking-[0.08em] select-none"
        >
          {"•".repeat(dotCount)}
        </span>
      )}
    </span>
  );
}
