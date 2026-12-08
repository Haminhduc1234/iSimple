import React from "react";

interface AppLogoProps {
  size?: "sm" | "md" | "lg";
}

export default function AppLogo({ size = "md" }: AppLogoProps) {
  const sizeClass =
    size === "sm"
      ? "w-8 h-8 rounded-xl"
      : size === "lg"
      ? "w-14 h-14 rounded-2xl"
      : "w-9 h-9 rounded-xl";

  return (
    <div
      className={`${sizeClass} bg-gradient-to-br from-brand-600 to-indigo-700 text-white flex items-center justify-center shadow-sm shrink-0`}
    >
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[68%] h-[68%]"
      >
        {/* Mái nhà gia đình */}
        <path
          d="M5.5 16.5L18 6.5L30.5 16.5"
          stroke="white"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Thân nhà / Khung lịch */}
        <path
          d="M8.5 15V27.5C8.5 28.6046 9.39543 29.5 10.5 29.5H25.5C26.6046 29.5 27.5 28.6046 27.5 27.5V15"
          stroke="white"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Biểu tượng gia đình + dấu tích tài chính/lịch bên trong */}
        <circle cx="18" cy="17.5" r="2.2" fill="#FDE047" />
        <path
          d="M13.5 25.5C13.5 23.0147 15.5147 21 18 21C20.4853 21 22.5 23.0147 22.5 25.5"
          stroke="#FDE047"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
