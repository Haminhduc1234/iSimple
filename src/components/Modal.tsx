"use client";

import React, { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";

// Stack theo dõi thứ tự modal đang mở để phím Escape chỉ đóng modal trên cùng
const openModalStack: string[] = [];

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  icon?: string;
  iconClassName?: string;
  headerActions?: React.ReactNode;
  /** Header tùy biến hoàn toàn (nút đóng X vẫn được đặt tự động ở góc trên bên phải nếu showCloseButton = true) */
  customHeader?: React.ReactNode;
  children: React.ReactNode;
  size?: "sm" | "md" | "lg";
  mobileSheet?: boolean;
  zIndex?: 90 | 95 | 100;
  disableClose?: boolean;
  closeOnBackdrop?: boolean;
  closeOnEsc?: boolean;
  showCloseButton?: boolean;
  panelClassName?: string;
  headerClassName?: string;
  bodyClassName?: string;
  dataConfirmModal?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<ModalProps["size"]>, string> = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-md",
  lg: "sm:max-w-2xl",
};

const CENTER_SIZE_CLASSES: Record<NonNullable<ModalProps["size"]>, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-2xl",
};

const Z_INDEX_CLASSES: Record<NonNullable<ModalProps["zIndex"]>, string> = {
  90: "z-[90]",
  95: "z-[95]",
  100: "z-[100]",
};

export function ModalCloseButton({
  onClick,
  disabled = false,
  className = "",
}: {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-600 flex items-center justify-center shrink-0 transition-all disabled:opacity-50 ${className}`}
      aria-label="Đóng"
    >
      <i className="fi fi-rr-cross-small text-xl" />
    </button>
  );
}

export default function Modal({
  open,
  onClose,
  title,
  icon,
  iconClassName = "text-brand-600",
  headerActions,
  customHeader,
  children,
  size = "md",
  mobileSheet = false,
  zIndex = 90,
  disableClose = false,
  closeOnBackdrop = true,
  closeOnEsc = true,
  showCloseButton = true,
  panelClassName = "",
  headerClassName = "",
  bodyClassName = "",
  dataConfirmModal = false,
}: ModalProps) {
  const modalId = useId();
  const [mounted, setMounted] = useState(false);
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      setRendered(true);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }

    setVisible(false);
    const timer = setTimeout(() => setRendered(false), 200);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    openModalStack.push(modalId);

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !closeOnEsc || disableClose) return;
      if (openModalStack[openModalStack.length - 1] === modalId) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("keydown", handleEsc);
      const idx = openModalStack.lastIndexOf(modalId);
      if (idx !== -1) openModalStack.splice(idx, 1);
    };
  }, [open, modalId, closeOnEsc, disableClose, onClose]);

  if (!mounted || !rendered) return null;

  const hasHeader = Boolean(customHeader || title);

  return createPortal(
    <div
      data-confirm-modal={dataConfirmModal ? "true" : undefined}
      onClick={() => {
        if (closeOnBackdrop && !disableClose) onClose();
      }}
      className={`fixed inset-0 !mt-0 ${Z_INDEX_CLASSES[zIndex]} flex ${
        mobileSheet
          ? "items-end sm:items-center justify-center p-0 sm:p-4"
          : "items-center justify-center p-2.5 sm:p-4"
      } bg-slate-900/50 backdrop-blur-sm transition-opacity duration-200 motion-reduce:transition-none ${
        visible ? "opacity-100" : "opacity-0 pointer-events-none"
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${
          mobileSheet ? `${SIZE_CLASSES[size]} rounded-t-3xl sm:rounded-3xl` : `${CENTER_SIZE_CLASSES[size]} rounded-3xl`
        } bg-white shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden transition-all duration-200 ease-out motion-reduce:transition-none ${
          visible
            ? "opacity-100 translate-y-0 scale-100"
            : mobileSheet
            ? "opacity-0 translate-y-8 sm:translate-y-3 sm:scale-95"
            : "opacity-0 translate-y-3 scale-95"
        } ${panelClassName}`}
      >
        {hasHeader && (
          <div
            className={`app-modal-header px-4 pt-4 pb-3 sm:px-6 sm:pt-6 sm:pb-3.5 border-b border-slate-100 flex items-start justify-between gap-2.5 sm:gap-3 shrink-0 ${headerClassName}`}
          >
            <div className="min-w-0 flex-1">
              {customHeader ? (
                customHeader
              ) : (
                <h3 className="app-modal-title font-bold text-slate-900 text-base flex items-center gap-2">
                  {icon && <i className={`app-modal-icon fi ${icon} ${iconClassName}`} />}
                  <span className="truncate">{title}</span>
                </h3>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {headerActions}
              {showCloseButton && (
                <ModalCloseButton onClick={onClose} disabled={disableClose} />
              )}
            </div>
          </div>
        )}

        <div className={`p-4 sm:p-6 overflow-y-auto flex-1 ${bodyClassName}`}>
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
