import React from "react";

const AMOUNT_TOKEN_REGEX = /([+-]\d[\d.]*\s*₫)/g;

/**
 * Tô màu đỏ cho số tiền chi (-... ₫) và xanh cho số tiền thu (+... ₫) trong chuỗi văn bản.
 */
export default function ColoredAmountText({ text }: { text: string }) {
  const parts = text.split(AMOUNT_TOKEN_REGEX);
  if (parts.length === 1) return <>{text}</>;

  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith("-") && part.endsWith("₫")) {
          return (
            <span key={idx} className="text-rose-600 font-extrabold">
              {part}
            </span>
          );
        }
        if (part.startsWith("+") && part.endsWith("₫")) {
          return (
            <span key={idx} className="text-emerald-600 font-extrabold">
              {part}
            </span>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}
