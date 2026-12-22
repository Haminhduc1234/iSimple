import React from "react";

/**
 * Icon pháo chùm Tết cổ truyền (SVG nhẹ, đối xứng, sắc nét mọi kích thước).
 */
export function FirecrackerClusterIcon({ className = "w-16 h-20" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Dây treo */}
      <path d="M32 2V16" stroke="#fde047" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="4" r="2.5" fill="#fde047" />

      {/* Thẻ treo hình thoi phía trên */}
      <path d="M32 10L42 20L32 30L22 20L32 10Z" fill="#dc2626" stroke="#fde047" strokeWidth="2" />
      <circle cx="32" cy="20" r="3" fill="#fde047" />

      {/* Dây trục giữa của chùm pháo */}
      <path d="M32 30V68" stroke="#fde047" strokeWidth="2.5" strokeLinecap="round" />

      {/* Nhánh trái */}
      <g>
        <rect x="12" y="31" width="16" height="7" rx="3" transform="rotate(18 28 34.5)" fill="#ef4444" stroke="#fde047" strokeWidth="1.2" />
        <rect x="11" y="42" width="17" height="7" rx="3" transform="rotate(14 28 45.5)" fill="#dc2626" stroke="#fde047" strokeWidth="1.2" />
        <rect x="13" y="53" width="15" height="7" rx="3" transform="rotate(16 28 56.5)" fill="#ef4444" stroke="#fde047" strokeWidth="1.2" />
      </g>

      {/* Nhánh phải (đối xứng qua trục x=32) */}
      <g transform="translate(64 0) scale(-1 1)">
        <rect x="12" y="31" width="16" height="7" rx="3" transform="rotate(18 28 34.5)" fill="#ef4444" stroke="#fde047" strokeWidth="1.2" />
        <rect x="11" y="42" width="17" height="7" rx="3" transform="rotate(14 28 45.5)" fill="#dc2626" stroke="#fde047" strokeWidth="1.2" />
        <rect x="13" y="53" width="15" height="7" rx="3" transform="rotate(16 28 56.5)" fill="#ef4444" stroke="#fde047" strokeWidth="1.2" />
      </g>

      {/* Nút thắt vàng */}
      <circle cx="32" cy="35" r="2.2" fill="#fde047" />
      <circle cx="32" cy="46" r="2.2" fill="#fde047" />
      <circle cx="32" cy="57" r="2.2" fill="#fde047" />

      {/* Tua rua vàng cuối chùm */}
      <path d="M32 67L26 77M32 67V78M32 67L38 77" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
