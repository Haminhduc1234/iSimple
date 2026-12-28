"use client";

import React, { useRef, useState } from "react";

interface SwipeableToastProps {
  title: string;
  body: string;
  variant?: "info" | "success" | "error";
  onClick: () => void;
  onDismiss: () => void;
}

export default function SwipeableToast({
  title,
  body,
  variant = "info",
  onClick,
  onDismiss,
}: SwipeableToastProps) {
  const [offsetY, setOffsetY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dismissing, setDismissing] = useState(false);

  const startYRef = useRef<number | null>(null);
  const currentDeltaRef = useRef(0);
  const didSwipeRef = useRef(false);

  const finishDrag = () => {
    if (startYRef.current === null) return;
    const deltaY = currentDeltaRef.current;
    startYRef.current = null;
    currentDeltaRef.current = 0;
    setDragging(false);

    if (deltaY < -32) {
      didSwipeRef.current = true;
      setDismissing(true);
      setOffsetY(-140);
      window.setTimeout(onDismiss, 180);
    } else {
      setOffsetY(0);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (dismissing) return;
    startYRef.current = e.touches[0].clientY;
    currentDeltaRef.current = 0;
    didSwipeRef.current = false;
    setDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null || dismissing) return;
    const deltaY = e.touches[0].clientY - startYRef.current;
    if (deltaY < -6) {
      didSwipeRef.current = true;
    }
    const clamped = deltaY < 0 ? deltaY : Math.min(18, deltaY * 0.2);
    currentDeltaRef.current = clamped;
    setOffsetY(clamped);
  };

  const handleTouchEnd = () => finishDrag();

  const opacity = dismissing
    ? 0
    : offsetY < 0
      ? Math.max(0.25, 1 + offsetY / 110)
      : 1;

  return (
    <div
      role="status"
      aria-live="polite"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onClick={() => {
        if (didSwipeRef.current || dismissing) {
          didSwipeRef.current = false;
          return;
        }
        onClick();
      }}
      style={{
        transform: `translate3d(0, ${offsetY}px, 0)`,
        opacity,
        transition: dragging ? "none" : "transform 180ms ease-out, opacity 180ms ease-out",
      }}
      className={`touch-none cursor-pointer fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-50 rounded-2xl p-4 shadow-xl border flex items-start gap-3 ${
        variant === "error"
          ? "bg-rose-950 text-white border-rose-700"
          : variant === "success"
          ? "app-toast bg-emerald-950 text-white border-emerald-700"
          : "app-toast bg-slate-900 text-white border-slate-700"
      }`}
    >
      <div
        className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 ${
          variant === "error"
            ? "bg-rose-600"
            : variant === "success"
            ? "app-toast-icon bg-emerald-600"
            : "app-toast-icon bg-brand-500"
        }`}
      >
        <i
          className={`fi ${
            variant === "error"
              ? "fi-rr-exclamation"
              : variant === "success"
              ? "fi-sr-check-circle"
              : "fi-sr-bell-ring"
          } text-base`}
        />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-sm truncate">{title}</p>
        <p className="text-xs text-white/80 mt-0.5 line-clamp-3">{body}</p>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss();
        }}
        className="text-white/60 hover:text-white p-1"
        aria-label="Đóng thông báo"
      >
        <i className="fi fi-rr-cross-small text-lg" />
      </button>
    </div>
  );
}
