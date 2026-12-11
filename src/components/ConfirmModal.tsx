"use client";

import React, { useEffect, useState } from "react";
import Modal from "@/components/Modal";

interface ConfirmModalProps {
  open: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}

export default function ConfirmModal({
  open,
  title = "Xác nhận xóa",
  message,
  confirmLabel = "Xóa",
  cancelLabel = "Hủy",
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setSubmitting(false);
    }
  }, [open]);

  const handleConfirmClick = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onCancel}
      size="sm"
      zIndex={100}
      disableClose={submitting}
      dataConfirmModal
      customHeader={
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <i className="fi fi-rr-trash text-lg" />
          </div>
          <div className="min-w-0">
            <h4 className="font-bold text-slate-900 text-base">{title}</h4>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">{message}</p>
          </div>
        </div>
      }
      headerClassName="!border-b-0 !pb-2"
      bodyClassName="!pt-2"
    >
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={submitting}
          onClick={onCancel}
          className="app-btn-secondary w-full disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={handleConfirmClick}
          className="min-h-[48px] px-4 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white font-semibold text-sm sm:text-base shadow-sm flex items-center justify-center gap-2 transition-all disabled:opacity-70"
        >
          {submitting && (
            <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
          )}
          <span>{submitting ? "Đang xóa..." : confirmLabel}</span>
        </button>
      </div>
    </Modal>
  );
}
