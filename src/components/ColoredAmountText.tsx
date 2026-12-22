import React from "react";

const AMOUNT_TOKEN_REGEX = /([+-]?\d[\d.]*\s*[₫đ])/g;

/**
 * Tô màu đỏ cho số tiền chi và xanh lá cho số tiền thu trong chuỗi văn bản.
 * Hỗ trợ cả định dạng cũ có dấu (+ / -) lẫn định dạng mới dựa theo ngữ cảnh "Thu" / "Chi".
 */
export default function ColoredAmountText({ text }: { text: string }) {
  const parts = text.split(AMOUNT_TOKEN_REGEX);
  if (parts.length === 1) return <>{text}</>;

  const lower = text.toLowerCase();
  const inferredType: "income" | "expense" | null =
    lower.includes("thu mới") || lower.includes("khoản thu")
      ? "income"
      : lower.includes("chi mới") || lower.includes("khoản chi")
        ? "expense"
        : null;

  return (
    <>
      {parts.map((part, idx) => {
        const isAmount = /^[+-]?\d[\d.]*\s*[₫đ]$/.test(part);
        if (!isAmount) {
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        }
        if (part.startsWith("-")) {
          return (
            <span key={idx} className="text-rose-600 font-extrabold">
              {part}
            </span>
          );
        }
        if (part.startsWith("+")) {
          return (
            <span key={idx} className="text-emerald-600 font-extrabold">
              {part}
            </span>
          );
        }
        if (inferredType === "income") {
          return (
            <span key={idx} className="text-emerald-600 font-extrabold">
              {part}
            </span>
          );
        }
        if (inferredType === "expense") {
          return (
            <span key={idx} className="text-rose-600 font-extrabold">
              {part}
            </span>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}
