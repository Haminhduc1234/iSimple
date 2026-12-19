"use client";

import React, { useRef, useState } from "react";

const DELETE_ACTION_WIDTH = 84;

interface SwipeableRowProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect?: () => void;
  onImmediateDelete: () => Promise<void>;
  deleteAriaLabel?: string;
  containerClassName?: string;
  contentClassName?: string;
  disabled?: boolean;
  children: React.ReactNode;
}

/**
 * Wrapper hỗ trợ vuốt sang trái (cảm ứng hoặc kéo chuột) để hiện nút xóa nhanh.
 */
export default function SwipeableRow({
  isOpen,
  onOpenChange,
  onSelect,
  onImmediateDelete,
  deleteAriaLabel = "Xóa ngay",
  containerClassName = "",
  contentClassName = "",
  disabled = false,
  children,
}: SwipeableRowProps) {
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const baseOffsetRef = useRef(0);
  const lockRef = useRef<"horizontal" | "vertical" | null>(null);
  const didDragRef = useRef(false);
  const isMouseDownRef = useRef(false);

  const currentOffset =
    dragOffset !== null ? dragOffset : isOpen ? -DELETE_ACTION_WIDTH : 0;

  const beginDrag = (clientX: number, clientY: number) => {
    if (deleting || disabled) return;
    startXRef.current = clientX;
    startYRef.current = clientY;
    baseOffsetRef.current = isOpen ? -DELETE_ACTION_WIDTH : 0;
    lockRef.current = null;
    didDragRef.current = false;
  };

  const moveDrag = (clientX: number, clientY: number) => {
    if (deleting || disabled) return;
    const dx = clientX - startXRef.current;
    const dy = clientY - startYRef.current;

    if (!lockRef.current) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      lockRef.current = Math.abs(dx) > Math.abs(dy) ? "horizontal" : "vertical";
    }

    if (lockRef.current !== "horizontal") return;
    didDragRef.current = true;
    const raw = baseOffsetRef.current + dx;
    const clamped = Math.max(-DELETE_ACTION_WIDTH - 12, Math.min(0, raw));
    setDragOffset(clamped);
  };

  const endDrag = () => {
    if (dragOffset !== null) {
      const shouldOpen = dragOffset < -DELETE_ACTION_WIDTH * 0.42;
      onOpenChange(shouldOpen);
      setDragOffset(null);
    }
    lockRef.current = null;
  };

  const handleRowClick = () => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    if (isOpen) {
      onOpenChange(false);
      return;
    }
    onSelect?.();
  };

  const handleImmediateDeleteClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (deleting) return;
    setDeleting(true);
    try {
      await onImmediateDelete();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className={`relative overflow-hidden select-none ${containerClassName}`}>
      <button
        type="button"
        disabled={deleting}
        onClick={handleImmediateDeleteClick}
        aria-label={deleteAriaLabel}
        style={{ width: `${DELETE_ACTION_WIDTH}px` }}
        className={`absolute inset-y-0 right-0 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white flex flex-col items-center justify-center gap-0.5 text-xs font-bold disabled:opacity-60 transition-colors ${
          currentOffset === 0 ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
        <i
          className={`fi ${deleting ? "fi-rr-spinner animate-spin" : "fi-rr-trash"} text-sm leading-none`}
        />
        <span>{deleting ? "Đang xóa" : "Xóa"}</span>
      </button>

      <div
        onClick={handleRowClick}
        onTouchStart={(e) => {
          const touch = e.touches[0];
          if (touch) beginDrag(touch.clientX, touch.clientY);
        }}
        onTouchMove={(e) => {
          const touch = e.touches[0];
          if (touch) moveDrag(touch.clientX, touch.clientY);
        }}
        onTouchEnd={endDrag}
        onTouchCancel={endDrag}
        onMouseDown={(e) => {
          if (disabled || e.button !== 0) return;
          isMouseDownRef.current = true;
          beginDrag(e.clientX, e.clientY);
        }}
        onMouseMove={(e) => {
          if (disabled || !isMouseDownRef.current) return;
          moveDrag(e.clientX, e.clientY);
        }}
        onMouseUp={() => {
          if (!isMouseDownRef.current) return;
          isMouseDownRef.current = false;
          endDrag();
        }}
        onMouseLeave={() => {
          if (!isMouseDownRef.current) return;
          isMouseDownRef.current = false;
          endDrag();
        }}
        style={{
          transform: `translateX(${currentOffset}px)`,
          transition:
            dragOffset !== null
              ? "none"
              : "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className={`relative z-10 ${disabled ? "touch-none" : "touch-pan-y"} ${contentClassName} ${
          currentOffset < -1 ? "!rounded-r-none" : ""
        }`}
      >
        {children}
      </div>
    </div>
  );
}
