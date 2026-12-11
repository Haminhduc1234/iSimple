"use client";

import React from "react";

interface MaskedAmountProps {
  value: string;
  visible: boolean;
  className?: string;
}

/**
 * Hiển thị số tiền hoặc dấu chấm ẩn có kích thước hộp đúng bằng text thật
 * để nút con mắt bên cạnh không bị dịch chuyển khi đóng/mở.
 */
export default function MaskedAmount({
  value,
  visible,
  className = "",
}: MaskedAmountProps) {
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
