"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatVND, toISODateString } from "@/lib/format";
import { FundHistoryAction, MoneyFund, Transaction, TransactionType } from "@/types";
import ActionMenu from "@/components/ActionMenu";
import ConfirmModal from "@/components/ConfirmModal";
import DateInput from "@/components/DateInput";
import LoadingState from "@/components/LoadingState";
import MaskedAmount from "@/components/MaskedAmount";
import Modal from "@/components/Modal";
import SwipeableRow from "@/components/SwipeableRow";

interface ExpenseTrackerViewProps {
  transactions: Transaction[];
  moneyFunds?: MoneyFund[];
  loadingTx?: boolean;
  loadingFunds?: boolean;
  openTransactionId?: string | null;
  onClearOpenTransactionId?: () => void;
  onAddTransaction: (data: Omit<Transaction, "id" | "userId" | "createdAt">) => Promise<void>;
  onUpdateTransaction: (
    id: string,
    data: Partial<
      Pick<Transaction, "type" | "amount" | "category" | "note" | "date" | "fundId" | "fundName">
    >
  ) => Promise<void>;
  onDeleteTransaction: (id: string) => Promise<void>;
  onAddFund?: (data: { name: string; amount: number; note?: string }) => Promise<void>;
  onUpdateFund?: (
    id: string,
    data: Partial<Pick<MoneyFund, "name" | "amount" | "note">> & {
      historyEntry?: {
        action: FundHistoryAction;
        amount: number;
        balanceAfter: number;
        note?: string;
      };
    }
  ) => Promise<void>;
  onDeleteFund?: (id: string) => Promise<void>;
  onReorderFunds?: (orderedIds: string[]) => Promise<void>;
  onNotify?: (title: string, body: string, variant?: "info" | "success" | "error") => void;
}

const EXPENSE_CATEGORIES = [
  { name: "Ăn uống", icon: "fi-rr-utensils" },
  { name: "Di chuyển", icon: "fi-rr-car" },
  { name: "Mua sắm", icon: "fi-rr-shopping-bag" },
  { name: "Hóa đơn", icon: "fi-rr-file-invoice-dollar" },
  { name: "Giải trí", icon: "fi-rr-gamepad" },
  { name: "Sức khỏe", icon: "fi-rr-heart" },
  { name: "Khác", icon: "fi-rr-apps" },
];

const INCOME_CATEGORIES = [
  { name: "Lương", icon: "fi-rr-briefcase" },
  { name: "Thưởng", icon: "fi-rr-gift" },
  { name: "Kinh doanh", icon: "fi-rr-chart-line-up" },
  { name: "Đầu tư", icon: "fi-rr-coins" },
  { name: "Khác", icon: "fi-rr-plus-small" },
];

function getCategoryIcon(category: string, type: TransactionType): string {
  const list = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  return list.find((c) => c.name === category)?.icon || "fi-rr-receipt";
}

const FUND_THEMES = [
  {
    cardBg: "bg-gradient-to-br from-amber-50 via-amber-50/40 to-orange-100/70",
    border: "border-amber-200 border-l-amber-500",
    iconBg: "from-amber-500 to-orange-500",
    amountText: "text-amber-700",
    badge: "bg-amber-100 text-amber-800",
    bar: "from-amber-500 to-orange-500",
    blob1: "bg-amber-400/20",
    blob2: "bg-orange-400/15",
    accentRing: "border-amber-300/50",
  },
  {
    cardBg: "bg-gradient-to-br from-emerald-50 via-emerald-50/40 to-teal-100/70",
    border: "border-emerald-200 border-l-emerald-500",
    iconBg: "from-emerald-500 to-teal-500",
    amountText: "text-emerald-700",
    badge: "bg-emerald-100 text-emerald-800",
    bar: "from-emerald-500 to-teal-500",
    blob1: "bg-emerald-400/20",
    blob2: "bg-teal-400/15",
    accentRing: "border-emerald-300/50",
  },
  {
    cardBg: "bg-gradient-to-br from-sky-50 via-sky-50/40 to-blue-100/70",
    border: "border-sky-200 border-l-sky-500",
    iconBg: "from-sky-500 to-blue-600",
    amountText: "text-sky-700",
    badge: "bg-sky-100 text-sky-800",
    bar: "from-sky-500 to-blue-600",
    blob1: "bg-sky-400/20",
    blob2: "bg-blue-400/15",
    accentRing: "border-sky-300/50",
  },
  {
    cardBg: "bg-gradient-to-br from-violet-50 via-violet-50/40 to-indigo-100/70",
    border: "border-violet-200 border-l-violet-500",
    iconBg: "from-violet-500 to-indigo-600",
    amountText: "text-violet-700",
    badge: "bg-violet-100 text-violet-800",
    bar: "from-violet-500 to-indigo-600",
    blob1: "bg-violet-400/20",
    blob2: "bg-indigo-400/15",
    accentRing: "border-violet-300/50",
  },
  {
    cardBg: "bg-gradient-to-br from-rose-50 via-rose-50/40 to-pink-100/70",
    border: "border-rose-200 border-l-rose-500",
    iconBg: "from-rose-500 to-pink-600",
    amountText: "text-rose-700",
    badge: "bg-rose-100 text-rose-800",
    bar: "from-rose-500 to-pink-600",
    blob1: "bg-rose-400/20",
    blob2: "bg-pink-400/15",
    accentRing: "border-rose-300/50",
  },
];

function getFundThemeIndex(fund: MoneyFund): number {
  if (typeof fund.colorIndex === "number" && Number.isFinite(fund.colorIndex)) {
    return ((fund.colorIndex % FUND_THEMES.length) + FUND_THEMES.length) % FUND_THEMES.length;
  }
  let hash = 0;
  for (let i = 0; i < fund.id.length; i++) {
    hash = (hash * 31 + fund.id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % FUND_THEMES.length;
}

export default function ExpenseTrackerView({
  transactions,
  moneyFunds = [],
  loadingTx = false,
  loadingFunds = false,
  openTransactionId,
  onClearOpenTransactionId,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onAddFund,
  onUpdateFund,
  onDeleteFund,
  onReorderFunds,
  onNotify,
}: ExpenseTrackerViewProps) {
  const today = new Date();
  const todayISO = toISODateString(today);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayISO = toISODateString(yesterday);
  const [showHistory, setShowHistory] = useState(false);
  const [visibleTxFields, setVisibleTxFields] = useState<
    Record<"income" | "expense" | "balance", boolean>
  >({
    income: false,
    expense: false,
    balance: false,
  });

  const toggleTxField = (field: "income" | "expense" | "balance") => {
    setVisibleTxFields((prev) => ({ ...prev, [field]: !prev[field] }));
  };
  const [showFilter, setShowFilter] = useState(false);
  const [filterType, setFilterType] = useState<"all" | TransactionType>("all");
  const [filterFromDate, setFilterFromDate] = useState("");
  const [filterToDate, setFilterToDate] = useState("");
  const [filterCreator, setFilterCreator] = useState("all");
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [cachedDetailTx, setCachedDetailTx] = useState<Transaction | null>(null);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<Transaction | null>(null);
  const [openSwipedTxId, setOpenSwipedTxId] = useState<string | null>(null);

  // Modal Quỹ (hũ tiền)
  const [showFundsModal, setShowFundsModal] = useState(false);
  const [showFundForm, setShowFundForm] = useState(false);
  const [editingFundId, setEditingFundId] = useState<string | null>(null);
  const [fundName, setFundName] = useState("");
  const [fundAmount, setFundAmount] = useState("");
  const [fundNote, setFundNote] = useState("");
  const [savingFund, setSavingFund] = useState(false);
  const [adjustFundId, setAdjustFundId] = useState<string | null>(null);
  const [adjustMode, setAdjustMode] = useState<"add" | "subtract">("add");
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustingFund, setAdjustingFund] = useState(false);
  const [confirmDeleteFund, setConfirmDeleteFund] = useState<MoneyFund | null>(null);
  const [openSwipedFundId, setOpenSwipedFundId] = useState<string | null>(null);
  const [historyFundId, setHistoryFundId] = useState<string | null>(null);
  const [selectedFundId, setSelectedFundId] = useState<string>("");
  const [draggingFundId, setDraggingFundId] = useState<string | null>(null);
  const [dragOrderIds, setDragOrderIds] = useState<string[] | null>(null);
  const [dragGhost, setDragGhost] = useState<{
    left: number;
    width: number;
    height: number;
    offsetY: number;
    clientY: number;
  } | null>(null);
  const fundsListRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const moneyFundsRef = useRef<MoneyFund[]>(moneyFunds);
  moneyFundsRef.current = moneyFunds;
  const onReorderFundsRef = useRef(onReorderFunds);
  onReorderFundsRef.current = onReorderFunds;
  const dragStateRef = useRef<{
    active: boolean;
    pointerType: string;
    fundId: string;
    pointerId: number;
    startX: number;
    startY: number;
    offsetY: number;
    left: number;
    width: number;
    height: number;
    orderIds: string[];
    originalIds: string[];
    lastClientY: number;
  } | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);

  const orderedFunds = useMemo(() => {
    if (!dragOrderIds) return moneyFunds;
    const map = new Map(moneyFunds.map((f) => [f.id, f]));
    return dragOrderIds.map((id) => map.get(id)).filter((f): f is MoneyFund => Boolean(f));
  }, [moneyFunds, dragOrderIds]);

  const draggingFund = useMemo(
    () => (draggingFundId ? moneyFunds.find((f) => f.id === draggingFundId) || null : null),
    [draggingFundId, moneyFunds]
  );

  const clearFundHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const stopFundAutoScroll = () => {
    if (autoScrollRafRef.current !== null) {
      window.cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
  };

  const updateFundDropPosition = (clientY: number) => {
    const state = dragStateRef.current;
    const container = fundsListRef.current;
    if (!state || !state.active || !container) return;

    const currentIds = state.orderIds;
    const fromIdx = currentIds.indexOf(state.fundId);
    if (fromIdx === -1) return;

    const rowEls = Array.from(container.querySelectorAll<HTMLElement>("[data-fund-id]"));
    const rects = new Map<string, DOMRect>();
    for (const el of rowEls) {
      const id = el.dataset.fundId;
      if (id) rects.set(id, el.getBoundingClientRect());
    }

    let toIdx = fromIdx;
    for (let i = 0; i < currentIds.length; i++) {
      const id = currentIds[i];
      if (id === state.fundId) continue;
      const rect = rects.get(id);
      if (!rect) continue;
      const midY = rect.top + rect.height / 2;
      if (i < fromIdx && clientY < midY) {
        toIdx = i;
        break;
      }
      if (i > fromIdx && clientY > midY) {
        toIdx = i;
      }
    }

    if (toIdx !== fromIdx) {
      const next = [...currentIds];
      next.splice(fromIdx, 1);
      next.splice(toIdx, 0, state.fundId);
      state.orderIds = next;
      setDragOrderIds(next);
    }
  };

  const runFundAutoScroll = () => {
    const state = dragStateRef.current;
    const container = fundsListRef.current;
    if (!state || !state.active || !container) {
      autoScrollRafRef.current = null;
      return;
    }
    const rect = container.getBoundingClientRect();
    const edge = 48;
    let delta = 0;
    if (state.lastClientY < rect.top + edge) {
      delta = -Math.ceil(((rect.top + edge - state.lastClientY) / edge) * 10);
    } else if (state.lastClientY > rect.bottom - edge) {
      delta = Math.ceil(((state.lastClientY - (rect.bottom - edge)) / edge) * 10);
    }
    if (delta !== 0) {
      container.scrollTop += delta;
      updateFundDropPosition(state.lastClientY);
    }
    autoScrollRafRef.current = window.requestAnimationFrame(runFundAutoScroll);
  };

  const finishFundDrag = () => {
    clearFundHoldTimer();
    stopFundAutoScroll();
    const state = dragStateRef.current;
    dragStateRef.current = null;
    if (!state || !state.active) return;

    const finalIds = state.orderIds;
    const originalIds = state.originalIds;
    setDraggingFundId(null);
    setDragOrderIds(null);
    setDragGhost(null);

    if (
      finalIds.length === originalIds.length &&
      finalIds.some((id, idx) => id !== originalIds[idx])
    ) {
      void onReorderFundsRef.current?.(finalIds);
    }
  };

  const activateFundDrag = (state: NonNullable<typeof dragStateRef.current>) => {
    if (state.active) return;
    clearFundHoldTimer();
    state.active = true;
    if (
      state.pointerType === "touch" &&
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      navigator.vibrate(15);
    }
    setOpenSwipedFundId(null);
    setDraggingFundId(state.fundId);
    setDragOrderIds([...state.orderIds]);
    setDragGhost({
      left: state.left,
      width: state.width,
      height: state.height,
      offsetY: state.offsetY,
      clientY: state.lastClientY,
    });
    stopFundAutoScroll();
    autoScrollRafRef.current = window.requestAnimationFrame(runFundAutoScroll);
  };

  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      const state = dragStateRef.current;
      if (!state || e.pointerId !== state.pointerId) return;

      if (!state.active) {
        const dx = e.clientX - state.startX;
        const dy = e.clientY - state.startY;
        state.lastClientY = e.clientY;
        // Trên desktop (chuột): kéo dọc > 5px là kích hoạt kéo thả ngay
        if (state.pointerType === "mouse" && Math.abs(dy) > 5 && Math.abs(dy) >= Math.abs(dx)) {
          activateFundDrag(state);
          updateFundDropPosition(e.clientY);
          return;
        }
        if (Math.hypot(dx, dy) > 10) {
          clearFundHoldTimer();
          dragStateRef.current = null;
        }
        return;
      }

      state.lastClientY = e.clientY;
      setDragGhost((prev) => (prev ? { ...prev, clientY: e.clientY } : null));
      updateFundDropPosition(e.clientY);
    };

    const handleWindowTouchMove = (e: TouchEvent) => {
      if (dragStateRef.current?.active && e.cancelable) {
        e.preventDefault();
      }
    };

    const handleWindowPointerUp = (e: PointerEvent) => {
      const state = dragStateRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      finishFundDrag();
    };

    window.addEventListener("pointermove", handleWindowPointerMove);
    window.addEventListener("pointerup", handleWindowPointerUp);
    window.addEventListener("pointercancel", handleWindowPointerUp);
    window.addEventListener("touchmove", handleWindowTouchMove, { passive: false });
    return () => {
      clearFundHoldTimer();
      stopFundAutoScroll();
      window.removeEventListener("pointermove", handleWindowPointerMove);
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerUp);
      window.removeEventListener("touchmove", handleWindowTouchMove);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFundPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    fundId: string
  ) => {
    if (moneyFunds.length < 2 || !onReorderFunds) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, a, input, select, textarea, [role="menu"], [data-action-menu]'
      )
    ) {
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const originalIds = moneyFundsRef.current.map((f) => f.id);
    const state = {
      active: false,
      pointerType: e.pointerType,
      fundId,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offsetY: e.clientY - rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
      orderIds: [...originalIds],
      originalIds,
      lastClientY: e.clientY,
    };
    dragStateRef.current = state;

    clearFundHoldTimer();
    holdTimerRef.current = window.setTimeout(() => {
      if (dragStateRef.current === state) {
        activateFundDrag(state);
      }
    }, e.pointerType === "mouse" ? 120 : 180);
  };

  const { netBalance } = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const tx of transactions) {
      if (tx.type === "income") inc += tx.amount || 0;
      else exp += tx.amount || 0;
    }
    return { netBalance: inc - exp };
  }, [transactions]);

  const totalFundsAmount = useMemo(
    () => moneyFunds.reduce((sum, f) => sum + (f.amount || 0), 0),
    [moneyFunds]
  );

  const unallocatedBalance = netBalance - totalFundsAmount;
  const availableToAllocate = Math.max(0, unallocatedBalance);

  const formatNumericInput = (raw: string) => {
    const digits = raw.replace(/\D/g, "");
    if (!digits) return "";
    return new Intl.NumberFormat("vi-VN").format(Number(digits));
  };

  const resetFundForm = () => {
    setShowFundForm(false);
    setEditingFundId(null);
    setFundName("");
    setFundAmount("");
    setFundNote("");
  };

  const handleSaveFund = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = fundName.trim();
    if (!trimmedName) return;
    setSavingFund(true);
    try {
      if (editingFundId) {
        await onUpdateFund?.(editingFundId, {
          name: trimmedName,
          note: fundNote.trim(),
        });
      } else {
        await onAddFund?.({
          name: trimmedName,
          amount: 0,
        });
      }
      resetFundForm();
    } finally {
      setSavingFund(false);
    }
  };

  const adjustingFundTarget = useMemo(
    () => moneyFunds.find((f) => f.id === adjustFundId) || null,
    [moneyFunds, adjustFundId]
  );

  const historyFundTarget = useMemo(
    () => moneyFunds.find((f) => f.id === historyFundId) || null,
    [moneyFunds, historyFundId]
  );

  const selectedSourceFund = useMemo(
    () => (selectedFundId ? moneyFunds.find((f) => f.id === selectedFundId) || null : null),
    [moneyFunds, selectedFundId]
  );

  const handleConfirmAdjustFund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingFundTarget) return;
    const delta = Number(adjustAmount.replace(/\D/g, "")) || 0;
    if (delta <= 0) return;
    if (adjustMode === "add" && delta > availableToAllocate) return;
    if (adjustMode === "subtract" && delta > adjustingFundTarget.amount) return;

    const nextAmount =
      adjustMode === "add"
        ? adjustingFundTarget.amount + delta
        : Math.max(0, adjustingFundTarget.amount - delta);
    setAdjustingFund(true);
    try {
      await onUpdateFund?.(adjustingFundTarget.id, {
        amount: nextAmount,
        historyEntry: {
          action: adjustMode,
          amount: delta,
          balanceAfter: nextAmount,
        },
      });
      setAdjustFundId(null);
      setAdjustAmount("");
    } finally {
      setAdjustingFund(false);
    }
  };

  useEffect(() => {
    if (detailTx) {
      setCachedDetailTx(detailTx);
    }
  }, [detailTx]);

  useEffect(() => {
    if (!openTransactionId) return;
    const found = transactions.find((t) => t.id === openTransactionId);
    if (found) {
      setDetailTx(found);
      onClearOpenTransactionId?.();
    }
  }, [openTransactionId, transactions, onClearOpenTransactionId]);

  const activeDetailTx = detailTx || cachedDetailTx;

  // Form thêm giao dịch
  const [type, setType] = useState<TransactionType>("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Ăn uống");
  const [date, setDate] = useState(todayISO);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setCategory(nextType === "expense" ? EXPENSE_CATEGORIES[0].name : INCOME_CATEGORIES[0].name);
    if (nextType === "income") {
      setSelectedFundId("");
    }
  };

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, "");
    if (!digits) {
      setAmount("");
      return;
    }
    setAmount(new Intl.NumberFormat("vi-VN").format(Number(digits)));
  };

  const [hiddenRecentNotes, setHiddenRecentNotes] = useState<Record<TransactionType, string[]>>({
    expense: [],
    income: [],
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("isimple_hidden_recent_notes");
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<Record<TransactionType, unknown>>;
      setHiddenRecentNotes({
        expense: Array.isArray(parsed.expense)
          ? parsed.expense.filter((x): x is string => typeof x === "string")
          : [],
        income: Array.isArray(parsed.income)
          ? parsed.income.filter((x): x is string => typeof x === "string")
          : [],
      });
    } catch {
      // Ignore invalid localStorage data
    }
  }, []);

  const handleHideRecentNote = (noteText: string) => {
    const key = noteText.trim().toLowerCase();
    if (!key) return;
    setHiddenRecentNotes((prev) => {
      if (prev[type].includes(key)) return prev;
      const next = {
        ...prev,
        [type]: [...prev[type], key],
      };
      try {
        window.localStorage.setItem("isimple_hidden_recent_notes", JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const recentNotes = useMemo(() => {
    const hiddenSet = new Set(hiddenRecentNotes[type]);
    const seen = new Set<string>();
    const list: string[] = [];
    for (const tx of transactions) {
      if (tx.type !== type || !tx.note) continue;
      const trimmed = tx.note.trim();
      const lower = trimmed.toLowerCase();
      if (!trimmed || hiddenSet.has(lower) || seen.has(lower)) continue;
      seen.add(lower);
      list.push(trimmed);
      if (list.length >= 5) break;
    }
    return list;
  }, [transactions, type, hiddenRecentNotes]);

  const numericAmount = Number(amount.replace(/\D/g, "")) || 0;

  const editingTx = useMemo(
    () => (editingTxId ? transactions.find((t) => t.id === editingTxId) || null : null),
    [editingTxId, transactions]
  );

  const maxExpenseAllowed = useMemo(() => {
    if (selectedSourceFund) {
      if (editingTx && editingTx.type === "expense" && editingTx.fundId === selectedSourceFund.id) {
        return selectedSourceFund.amount + editingTx.amount;
      }
      return selectedSourceFund.amount;
    }
    if (!editingTx) return availableToAllocate;
    if (editingTx.type === "expense") {
      return editingTx.fundId
        ? availableToAllocate
        : Math.max(0, unallocatedBalance + editingTx.amount);
    }
    return Math.max(0, unallocatedBalance - editingTx.amount);
  }, [availableToAllocate, editingTx, selectedSourceFund, unallocatedBalance]);

  const isExpenseOverBudget = type === "expense" && numericAmount > maxExpenseAllowed;

  const startEditTx = (tx: Transaction) => {
    setShowHistory(false);
    setEditingTxId(tx.id);
    setType(tx.type);
    setAmount(new Intl.NumberFormat("vi-VN").format(tx.amount));
    setCategory(tx.category);
    setDate(tx.date);
    setNote(tx.note || "");
    setSelectedFundId(tx.type === "expense" ? tx.fundId || "" : "");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const cancelEditTx = () => {
    setEditingTxId(null);
    setAmount("");
    setNote("");
    setDate(todayISO);
    setSelectedFundId("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount.replace(/\D/g, ""));
    if (!numericAmount || numericAmount <= 0 || isExpenseOverBudget) return;

    setSubmitting(true);
    try {
      if (editingTxId) {
        const useFund = type === "expense" ? selectedSourceFund : null;
        await onUpdateTransaction(editingTxId, {
          type,
          amount: numericAmount,
          category,
          date,
          note: note.trim(),
          fundId: useFund ? useFund.id : "",
          fundName: useFund ? useFund.name : "",
        });
        setEditingTxId(null);
        setSelectedFundId("");
        onNotify?.(
          "Đã cập nhật giao dịch",
          `${type === "income" ? "Thu" : "Chi"} ${formatVND(numericAmount)} • ${category}${note.trim() ? ` (${note.trim()})` : ""}`,
          "success"
        );
      } else {
        const useFund = type === "expense" ? selectedSourceFund : null;
        await onAddTransaction({
          type,
          amount: numericAmount,
          category,
          date,
          note: note.trim(),
          ...(useFund ? { fundId: useFund.id, fundName: useFund.name } : {}),
        });
        if (useFund) {
          const nextBalance = Math.max(0, useFund.amount - numericAmount);
          await onUpdateFund?.(useFund.id, {
            amount: nextBalance,
            historyEntry: {
              action: "spend",
              amount: numericAmount,
              balanceAfter: nextBalance,
              note: `${category}${note.trim() ? ` - ${note.trim()}` : ""}`,
            },
          });
          setSelectedFundId("");
        }
        onNotify?.(
          type === "income" ? "Đã lưu khoản thu" : "Đã lưu khoản chi",
          `${formatVND(numericAmount)} • ${category}${useFund ? ` (Từ quỹ ${useFund.name})` : ""}${note.trim() ? ` (${note.trim()})` : ""}`,
          "success"
        );
      }
      setAmount("");
      setNote("");
      if (type === "income") {
        handleTypeChange("expense");
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Danh sách người thêm duy nhất từ giao dịch
  const creatorOptions = useMemo(() => {
    const map = new Map<string, string>();
    transactions.forEach((t) => {
      if (t.userId) {
        map.set(t.userId, t.createdByName || "Thành viên");
      }
    });
    return Array.from(map.entries()).map(([uid, name]) => ({ uid, name }));
  }, [transactions]);

  const handleQuickThisMonth = () => {
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    setFilterFromDate(toISODateString(firstDay));
    setFilterToDate(toISODateString(lastDay));
  };

  const handleClearDates = () => {
    setFilterFromDate("");
    setFilterToDate("");
  };

  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((t) => (filterType === "all" ? true : t.type === filterType))
      .filter((t) => (filterFromDate ? t.date >= filterFromDate : true))
      .filter((t) => (filterToDate ? t.date <= filterToDate : true))
      .filter((t) => (filterCreator === "all" ? true : t.userId === filterCreator))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [transactions, filterType, filterFromDate, filterToDate, filterCreator]);

  const filteredSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of filteredTransactions) {
      if (t.type === "income") income += t.amount;
      else expense += t.amount;
    }
    return { income, expense, balance: income - expense };
  }, [filteredTransactions]);

  const handleExportCsv = () => {
    if (filteredTransactions.length === 0) return;
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const header = ["Ngày", "Loại", "Danh mục", "Số tiền (VNĐ)", "Ghi chú", "Người tạo", "Người sửa"];
    const rows = filteredTransactions.map((t) => [
      t.date.split("-").reverse().join("/"),
      t.type === "income" ? "Thu" : "Chi",
      t.category,
      String(t.amount),
      t.note || "",
      t.createdByName || "",
      t.updatedByName || "",
    ]);
    const csvContent =
      "\uFEFF" +
      [header.map(escapeCsv).join(","), ...rows.map((r) => r.map(escapeCsv).join(","))].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const suffix =
      filterFromDate || filterToDate
        ? `_${filterFromDate || "dau"}_${filterToDate || "cuoi"}`
        : "";
    a.download = `lich-su-thu-chi${suffix}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Nhóm giao dịch theo ngày
  const groupedByDate = useMemo(() => {
    const groups: Record<string, Transaction[]> = {};
    filteredTransactions.forEach((tx) => {
      if (!groups[tx.date]) groups[tx.date] = [];
      groups[tx.date].push(tx);
    });
    return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredTransactions]);

  const hasActiveFilter =
    filterType !== "all" ||
    Boolean(filterFromDate) ||
    Boolean(filterToDate) ||
    filterCreator !== "all";

  const handleResetFilters = () => {
    setFilterType("all");
    setFilterFromDate("");
    setFilterToDate("");
    setFilterCreator("all");
  };

  const categories = type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  return (
    <div className="max-w-2xl mx-auto space-y-3 sm:space-y-5">
      <form
        onSubmit={handleSubmit}
        className="relative overflow-hidden app-card bg-gradient-to-tr from-brand-50/50 via-white to-sky-50/50 p-3.5 sm:p-5 space-y-3 sm:space-y-4"
      >
        <div className="pointer-events-none absolute -left-10 -bottom-10 w-40 h-40 rounded-full bg-sky-400/15" />
        <div className="pointer-events-none absolute right-6 -top-8 w-24 h-24 rounded-full border border-brand-200/50" />
        <div className="pointer-events-none absolute right-4 bottom-16 w-10 h-10 rounded-2xl rotate-12 bg-indigo-300/15" />

        <div className="relative z-10 !mt-0 flex items-center justify-between gap-2">
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <span>{editingTxId ? "Sửa thu chi" : "Thêm thu chi"}</span>
          </h3>
          <div className="flex items-center gap-2">
            {editingTxId && (
              <button
                type="button"
                onClick={cancelEditTx}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Hủy
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowFundsModal(true)}
              title="Quỹ (Hũ tiền)"
              aria-label="Quỹ (Hũ tiền)"
              className="relative w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 active:scale-95 text-white shadow-[0_6px_16px_-4px_rgba(245,158,11,0.45)] ring-2 ring-white/80 flex items-center justify-center transition-all"
            >
              <i className="fi fi-rr-sack-dollar text-lg leading-none" />
            </button>
            <button
              type="button"
              onClick={() => setShowHistory(true)}
              title="Lịch sử giao dịch"
              aria-label="Lịch sử giao dịch"
              className="relative w-10 h-10 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 active:scale-95 text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.45)] ring-2 ring-white/80 flex items-center justify-center transition-all"
            >
              <i className="fi fi-rr-time-past text-lg" />
            </button>
          </div>
        </div>

        {/* Toggle Thu / Chi to rõ */}
        <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-2xl">
          <button
            type="button"
            onClick={() => handleTypeChange("expense")}
            className={`min-h-[46px] rounded-xl text-sm font-bold transition-all ${type === "expense"
              ? "bg-rose-600 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
              }`}
          >
            Chi
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange("income")}
            className={`min-h-[46px] rounded-xl text-sm font-bold transition-all ${type === "income"
              ? "bg-emerald-600 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
              }`}
          >
            Thu
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5 gap-2">
            <label className="block text-xs font-semibold text-slate-600">Số tiền (VNĐ)</label>
            {amount && (
              <button
                type="button"
                onClick={() => setAmount("")}
                className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 transition-colors shrink-0"
              >
                Xóa số tiền
              </button>
            )}
          </div>
          <div className="relative">
            <input
              type="text"
              inputMode="numeric"
              required
              value={amount}
              onChange={handleAmountChange}
              placeholder="VD: 50.000"
              className={`app-input !pr-14 text-lg font-bold ${
                type === "expense" ? "!text-rose-600" : "!text-emerald-600"
              } ${isExpenseOverBudget ? "!border-rose-400 !ring-rose-200" : ""}`}
            />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
              VNĐ
            </span>
          </div>
          {isExpenseOverBudget && (
            <p className="text-[11px] font-semibold text-rose-600 mt-1.5">
              {selectedSourceFund
                ? `Số tiền chi vượt quá số dư quỹ "${selectedSourceFund.name}" (${formatVND(maxExpenseAllowed)})`
                : "Số tiền chi không được vượt quá số dư khả dụng"}
            </p>
          )}
        </div>

        {type === "expense" && moneyFunds.length > 0 && (
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Nguồn tiền chi
            </label>
            <select
              value={selectedFundId}
              onChange={(e) => setSelectedFundId(e.target.value)}
              aria-label="Nguồn tiền chi"
              className="app-select !min-h-[42px] !py-2 text-xs sm:text-sm font-medium"
            >
              <option value="">
                Số dư khả dụng ({formatVND(availableToAllocate)})
              </option>
              {moneyFunds.map((f) => {
                const effectiveMax =
                  editingTx && editingTx.type === "expense" && editingTx.fundId === f.id
                    ? f.amount + editingTx.amount
                    : f.amount;
                return (
                  <option key={f.id} value={f.id} disabled={effectiveMax <= 0}>
                    Quỹ: {f.name} ({formatVND(f.amount)})
                  </option>
                );
              })}
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">Danh mục</label>
          <div className="flex overflow-x-auto gap-2 pb-1 -mx-1 px-1 sm:grid sm:grid-cols-3 sm:overflow-visible sm:pb-0 sm:mx-0 sm:px-0">
            {categories.map((cat) => {
              const selected = category === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => setCategory(cat.name)}
                  className={`shrink-0 min-h-[34px] px-3 py-1.5 rounded-xl border text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-all active:scale-95 ${selected
                    ? "border-brand-600 bg-brand-50 text-brand-700 font-bold shadow-xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                >
                  <i className={`fi ${cat.icon} text-sm`} />
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="min-w-0">
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-600">Ngày</label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDate(todayISO)}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition-colors ${date === todayISO
                    ? "bg-brand-100 text-brand-700"
                    : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                    }`}
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={() => setDate(yesterdayISO)}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition-colors ${date === yesterdayISO
                    ? "bg-brand-100 text-brand-700"
                    : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                    }`}
                >
                  Hôm qua
                </button>
              </div>
            </div>
            <DateInput
              required
              value={date}
              onChange={setDate}
              aria-label="Ngày giao dịch"
            />
          </div>
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Ghi chú</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Chi tiết..."
              className="app-input"
            />
          </div>
        </div>

        {recentNotes.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400 mr-0.5">Gần đây:</span>
            {recentNotes.map((item) => {
              const active = note.trim() === item;
              return (
                <div
                  key={item}
                  className={`inline-flex items-center rounded-xl border text-xs transition-all ${active
                    ? "border-brand-300 bg-brand-50 text-brand-700 font-semibold"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                >
                  <button
                    type="button"
                    onClick={() => setNote(item)}
                    className="pl-2.5 pr-1.5 py-1 active:scale-95"
                  >
                    {item}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleHideRecentNote(item)}
                    aria-label={`Xóa gợi ý ${item}`}
                    title="Xóa gợi ý"
                    className={`pr-2 pl-0.5 py-1 transition-colors ${active
                      ? "text-brand-400 hover:text-rose-600"
                      : "text-slate-400 hover:text-rose-600"
                      }`}
                  >
                    <i className="fi fi-rr-cross-small text-xs leading-none" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || numericAmount <= 0 || isExpenseOverBudget}
          className="app-btn-primary disabled:opacity-50"
        >
          {submitting ? (
            <>
              <i className="fi fi-rr-spinner animate-spin text-base leading-none" />
              <span>Đang lưu...</span>
            </>
          ) : editingTxId ? (
            "Cập nhật giao dịch"
          ) : type === "expense" ? (
            "Lưu khoản chi"
          ) : (
            "Lưu khoản thu"
          )}
        </button>
      </form>

      {/* Popup Lịch sử giao dịch & Bộ lọc */}
      <Modal
        open={showHistory}
        onClose={() => {
          setShowHistory(false);
          setOpenSwipedTxId(null);
        }}
        size="lg"
        zIndex={90}
        headerClassName="bg-gradient-to-r from-emerald-50/50 via-white to-teal-50/50 !p-3.5 sm:!p-5 !items-center"
        bodyClassName="!p-0 flex flex-col !overflow-hidden min-h-0"
        customHeader={
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <i className="fi fi-rr-time-past text-sm sm:text-base" />
            </div>
            <h3 className="font-bold text-slate-900 text-sm sm:text-lg truncate">
              Lịch sử ({filteredTransactions.length})
            </h3>
          </div>
        }
        headerActions={
          <div className="flex items-center gap-1.5">
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                title="Xóa lọc"
                aria-label="Xóa lọc"
                className="h-9 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-1 transition-all active:scale-95"
              >
                <i className="fi fi-rr-cross-circle text-xs" />
                <span className="hidden sm:inline">Xóa lọc</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowFilter(true)}
              title="Lọc"
              aria-label="Lọc"
              className={`h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 ${showFilter || hasActiveFilter
                ? "bg-brand-50 border-brand-200 text-brand-700"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
            >
              <i className="fi fi-rr-filter text-xs" />
              <span>Lọc</span>
            </button>
            <button
              type="button"
              disabled={filteredTransactions.length === 0}
              onClick={handleExportCsv}
              title="Export CSV"
              aria-label="Export CSV"
              className="h-9 px-2.5 sm:px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 transition-all"
            >
              <i className="fi fi-rr-download text-xs" />
              <span className="hidden sm:inline">Export CSV</span>
              <span className="sm:hidden">CSV</span>
            </button>
          </div>
        }
      >
        {/* 1 Card gộp Tổng thu, Tổng chi & Số dư (ẩn sau nút mắt) */}
        {!loadingTx && (
          <div className="shrink-0 p-3 sm:p-4 pb-2.5 sm:pb-3 bg-white border-b border-slate-100">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-50/90 via-sky-50/80 to-rose-50/85 p-3 sm:p-4 shadow-xs">
              <div className="pointer-events-none absolute -right-5 -top-5 w-20 h-20 rounded-full bg-rose-400/15" />
              <div className="pointer-events-none absolute -left-5 -bottom-5 w-20 h-20 rounded-full bg-emerald-400/15" />
              <div className="pointer-events-none absolute left-1/2 -top-3 w-10 h-10 rounded-xl rotate-12 bg-brand-400/10" />

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/70">
                {/* Tổng thu */}
                <div className="pb-2 lg:pb-0 lg:pr-3 flex items-center justify-between gap-2 min-w-0">
                  <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Tổng thu</span>
                  </p>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MaskedAmount
                      value={`+${formatVND(filteredSummary.income)}`}
                      visible={visibleTxFields.income}
                      fixedDots={8}
                      className="text-sm sm:text-base font-extrabold text-emerald-800"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTxField("income");
                      }}
                      title={visibleTxFields.income ? "Ẩn" : "Xem"}
                      aria-label="Ẩn hoặc hiện tổng thu"
                      className="w-6 h-6 rounded-lg bg-white/80 hover:bg-white text-emerald-700 flex items-center justify-center shrink-0 transition-colors"
                    >
                      <i
                        className={`fi ${visibleTxFields.income ? "fi-rr-eye-crossed" : "fi-rr-eye"
                          } text-xs`}
                      />
                    </button>
                  </div>
                </div>

                {/* Tổng chi */}
                <div className="py-2 lg:py-0 lg:px-3 flex items-center justify-between gap-2 min-w-0">
                  <p className="text-xs font-semibold text-rose-800 flex items-center gap-1.5 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span>Tổng chi</span>
                  </p>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MaskedAmount
                      value={`-${formatVND(filteredSummary.expense)}`}
                      visible={visibleTxFields.expense}
                      fixedDots={8}
                      className="text-sm sm:text-base font-extrabold text-rose-800"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTxField("expense");
                      }}
                      title={visibleTxFields.expense ? "Ẩn" : "Xem"}
                      aria-label="Ẩn hoặc hiện tổng chi"
                      className="w-6 h-6 rounded-lg bg-white/80 hover:bg-white text-rose-700 flex items-center justify-center shrink-0 transition-colors"
                    >
                      <i
                        className={`fi ${visibleTxFields.expense ? "fi-rr-eye-crossed" : "fi-rr-eye"
                          } text-xs`}
                      />
                    </button>
                  </div>
                </div>

                {/* Số dư */}
                <div className="pt-2 lg:pt-0 lg:pl-3 flex items-center justify-between gap-2 min-w-0">
                  <p className="text-xs font-semibold text-brand-800 flex items-center gap-1.5 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-brand-600" />
                    <span>Số dư</span>
                  </p>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MaskedAmount
                      value={`${filteredSummary.balance >= 0 ? "" : "-"}${formatVND(
                        Math.abs(filteredSummary.balance)
                      )}`}
                      visible={visibleTxFields.balance}
                      fixedDots={8}
                      className={`text-sm sm:text-base font-extrabold ${filteredSummary.balance >= 0 ? "text-brand-800" : "text-rose-700"
                        }`}
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTxField("balance");
                      }}
                      title={visibleTxFields.balance ? "Ẩn" : "Xem"}
                      aria-label="Ẩn hoặc hiện số dư"
                      className="w-6 h-6 rounded-lg bg-white/80 hover:bg-white text-brand-700 flex items-center justify-center shrink-0 transition-colors"
                    >
                      <i
                        className={`fi ${visibleTxFields.balance ? "fi-rr-eye-crossed" : "fi-rr-eye"
                          } text-xs`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto">
        {loadingTx ? (
          <div className="p-3.5 sm:p-5">
            <LoadingState label="Đang tải lịch sử giao dịch..." />
          </div>
        ) : groupedByDate.length === 0 ? (
          <div className="text-center py-12 px-4 text-slate-400">
            <i className="fi fi-rr-receipt text-3xl mb-2 block" />
            <p className="text-sm">Không có giao dịch nào phù hợp bộ lọc.</p>
          </div>
        ) : (
          <div className="bg-white">
            {groupedByDate.map(([dateStr, items]) => (
              <div key={dateStr}>
                <div className="px-3.5 py-1.5 sm:px-5 bg-slate-50/95 border-y border-slate-100 text-[11px] font-bold text-slate-500">
                  Ngày {dateStr.split("-").reverse().join("/")}
                </div>
                <div className="divide-y divide-slate-100">
                  {items.map((tx) => (
                    <SwipeableRow
                      key={tx.id}
                      isOpen={openSwipedTxId === tx.id}
                      onOpenChange={(open) => setOpenSwipedTxId(open ? tx.id : null)}
                      onSelect={() => setDetailTx(tx)}
                      onImmediateDelete={async () => {
                        await onDeleteTransaction(tx.id);
                        setOpenSwipedTxId((prev) => (prev === tx.id ? null : prev));
                      }}
                      deleteAriaLabel="Xóa giao dịch ngay"
                      containerClassName="bg-white"
                      contentClassName="bg-white cursor-pointer px-3.5 py-2 sm:px-5 sm:py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${tx.type === "income"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-rose-100 text-rose-700"
                            }`}
                        >
                          <i className={`fi ${getCategoryIcon(tx.category, tx.type)} text-xs sm:text-sm`} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm text-slate-900 truncate leading-snug">
                            <span className="font-semibold">{tx.category}</span>
                            {tx.fundName && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Quỹ: {tx.fundName}
                              </span>
                            )}
                            {tx.note && (
                              <span className="text-slate-500 font-normal"> · {tx.note}</span>
                            )}
                          </p>
                          {(tx.createdByName || tx.updatedByName) && (
                            <p className="text-[10px] sm:text-[11px] text-slate-400 truncate leading-tight">
                              {tx.createdByName ? `Tạo: ${tx.createdByName}` : ""}
                              {tx.updatedByName ? ` · Sửa: ${tx.updatedByName}` : ""}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`text-xs sm:text-sm font-bold ${tx.type === "income" ? "text-emerald-600" : "text-rose-600"
                            }`}
                        >
                          {tx.type === "income" ? "+" : "-"}
                          {formatVND(tx.amount)}
                        </span>
                        <ActionMenu
                          onEdit={() => startEditTx(tx)}
                          onDelete={() => setConfirmDeleteTx(tx)}
                        />
                      </div>
                    </SwipeableRow>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        </div>
      </Modal>

      {/* Popup Bộ lọc lịch sử giao dịch (nằm đè lên popup lịch sử) */}
      <Modal
        open={showHistory && showFilter}
        onClose={() => setShowFilter(false)}
        size="md"
        zIndex={95}
        bodyClassName="space-y-4"
        customHeader={
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
              <i className="fi fi-rr-filter text-base" />
            </div>
            <h4 className="font-bold text-slate-900 text-base">Bộ lọc giao dịch</h4>
          </div>
        }
      >

        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            {(["all", "expense", "income"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterType(tab)}
                className={`py-2 rounded-lg transition-colors ${filterType === tab ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                  }`}
              >
                {tab === "all" ? "Tất cả" : tab === "expense" ? "Chi" : "Thu"}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={handleQuickThisMonth}
                className="px-2.5 py-1 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-semibold transition-colors"
              >
                Tháng này
              </button>
              {(filterFromDate || filterToDate) && (
                <button
                  type="button"
                  onClick={handleClearDates}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold"
                >
                  Xóa ngày
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Từ ngày
                </label>
                <DateInput
                  value={filterFromDate}
                  onChange={setFilterFromDate}
                  aria-label="Từ ngày"
                  className="!min-h-[42px] !py-2 text-xs sm:text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Đến ngày
                </label>
                <DateInput
                  value={filterToDate}
                  onChange={setFilterToDate}
                  aria-label="Đến ngày"
                  className="!min-h-[42px] !py-2 text-xs sm:text-sm"
                />
              </div>
            </div>
          </div>

          <div className="min-w-0">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Người thêm
            </label>
            <select
              value={filterCreator}
              onChange={(e) => setFilterCreator(e.target.value)}
              aria-label="Người thêm"
              className="app-select !min-h-[42px] !py-2 text-xs sm:text-sm"
            >
              <option value="all">Tất cả người thêm</option>
              {creatorOptions.map((c) => (
                <option key={c.uid} value={c.uid}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleResetFilters}
            className="app-btn-secondary w-full"
          >
            Đặt lại
          </button>
          <button
            type="button"
            onClick={() => setShowFilter(false)}
            className="app-btn-primary w-full"
          >
            Áp dụng ({filteredTransactions.length})
          </button>
        </div>
      </Modal>

      {/* Popup Chi tiết giao dịch */}
      <Modal
        open={Boolean(detailTx)}
        onClose={() => setDetailTx(null)}
        size="md"
        zIndex={95}
        bodyClassName="space-y-4"
        customHeader={
          activeDetailTx && (
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${activeDetailTx.type === "income"
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-rose-100 text-rose-700"
                  }`}
              >
                <i
                  className={`fi ${getCategoryIcon(activeDetailTx.category, activeDetailTx.type)} text-lg`}
                />
              </div>
              <div className="min-w-0">
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${activeDetailTx.type === "income"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-rose-100 text-rose-700"
                    }`}
                >
                  {activeDetailTx.type === "income" ? "Khoản Thu" : "Khoản Chi"}
                </span>
                <h4 className="font-bold text-slate-900 text-base mt-1 truncate">
                  {activeDetailTx.category}
                </h4>
              </div>
            </div>
          )
        }
      >
        {activeDetailTx && (
          <>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 text-center">
              <p className="text-xs font-semibold text-slate-500 uppercase">Số tiền</p>
              <p
                className={`text-2xl sm:text-3xl font-extrabold mt-1 ${activeDetailTx.type === "income" ? "text-emerald-600" : "text-rose-600"
                  }`}
              >
                {activeDetailTx.type === "income" ? "+" : "-"}
                {formatVND(activeDetailTx.amount)}
              </p>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Ngày giao dịch</span>
                <span className="font-semibold text-slate-900">
                  {activeDetailTx.date.split("-").reverse().join("/")}
                </span>
              </div>

              {activeDetailTx.fundName && (
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Nguồn tiền</span>
                  <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-xs font-bold">
                    Quỹ: {activeDetailTx.fundName}
                  </span>
                </div>
              )}

              <div className="py-1.5 border-b border-slate-100">
                <span className="text-slate-500 block mb-1">Ghi chú</span>
                <p className="font-medium text-slate-800 whitespace-pre-wrap">
                  {activeDetailTx.note || "Không có ghi chú"}
                </p>
              </div>

              <div className="flex items-center justify-between py-1 text-xs text-slate-500">
                <span>
                  Người tạo: <strong className="text-slate-800">{activeDetailTx.createdByName || "—"}</strong>
                </span>
                <span>{new Date(activeDetailTx.createdAt).toLocaleString("vi-VN")}</span>
              </div>

              {activeDetailTx.updatedByName && (
                <div className="flex items-center justify-between py-1 text-xs text-slate-500">
                  <span>
                    Sửa lần cuối: <strong className="text-slate-800">{activeDetailTx.updatedByName}</strong>
                  </span>
                  {activeDetailTx.updatedAt && (
                    <span>{new Date(activeDetailTx.updatedAt).toLocaleString("vi-VN")}</span>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  const target = activeDetailTx;
                  setDetailTx(null);
                  startEditTx(target);
                }}
                className="app-btn-secondary w-full"
              >
                <i className="fi fi-rr-edit text-brand-600 text-sm" />
                <span>Sửa</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = activeDetailTx;
                  setDetailTx(null);
                  setConfirmDeleteTx(target);
                }}
                className="min-h-[48px] px-4 py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors"
              >
                <i className="fi fi-rr-trash text-sm" />
                <span>Xóa</span>
              </button>
            </div>
          </>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteTx)}
        title="Xác nhận xóa giao dịch"
        message={
          confirmDeleteTx
            ? `Bạn có chắc muốn xóa khoản ${confirmDeleteTx.type === "income" ? "thu" : "chi"} ${formatVND(confirmDeleteTx.amount)} (${confirmDeleteTx.category})?`
            : ""
        }
        onCancel={() => setConfirmDeleteTx(null)}
        onConfirm={async () => {
          if (confirmDeleteTx) {
            await onDeleteTransaction(confirmDeleteTx.id);
            setConfirmDeleteTx(null);
          }
        }}
      />

      {/* Modal Quỹ (Hũ tiền) */}
      <Modal
        open={showFundsModal}
        onClose={() => {
          setShowFundsModal(false);
          setAdjustFundId(null);
          setAdjustAmount("");
          setOpenSwipedFundId(null);
          resetFundForm();
        }}
        size="lg"
        mobileSheet
        zIndex={90}
        headerClassName="bg-gradient-to-r from-amber-50/80 via-white to-orange-50/70 !p-3.5 sm:!p-5 !items-center"
        bodyClassName="bg-slate-50/80 flex flex-col gap-3.5 !overflow-hidden min-h-0"
        customHeader={
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white shadow-xs flex items-center justify-center shrink-0">
              <i className="fi fi-rr-sack-dollar text-base" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-sm sm:text-lg truncate">
                Quỹ gia đình ({moneyFunds.length})
              </h3>
            </div>
          </div>
        }
        headerActions={
          <button
            type="button"
            onClick={() => {
              setEditingFundId(null);
              setFundName("");
              setFundAmount("");
              setFundNote("");
              setShowFundForm(true);
            }}
            className="h-9 px-3.5 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 active:scale-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
          >
            <i className="fi fi-rr-plus-small text-sm leading-none" />
            <span>Tạo quỹ</span>
          </button>
        }
      >
        {/* 3 card hiển thị Dư Thu - Chi, Đã vào quỹ & Khả dụng (không bọc khối ngoài) */}
        <div className="grid grid-cols-3 gap-2 text-center shrink-0">
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-sky-100/70 border border-indigo-200/80 px-2 py-2.5 shadow-xs">
            <div className="pointer-events-none absolute -right-3 -top-3 w-10 h-10 rounded-full bg-indigo-400/15" />
            <div className="pointer-events-none absolute -left-3 -bottom-3 w-8 h-8 rounded-full border border-sky-300/40" />
            <p
              className={`relative z-10 text-[10px] sm:text-[11px] font-semibold ${netBalance >= 0 ? "text-indigo-700" : "text-rose-600"
                }`}
            >
              Dư Thu - Chi
            </p>
            <p
              className={`relative z-10 text-xs sm:text-sm font-extrabold mt-0.5 truncate ${netBalance >= 0 ? "text-indigo-700" : "text-rose-600"
                }`}
            >
              {formatVND(netBalance)}
            </p>
          </div>

          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-50 via-amber-50/50 to-orange-100/80 border border-amber-200/90 px-2 py-2.5 shadow-xs">
            <div className="pointer-events-none absolute -right-3 -top-3 w-10 h-10 rounded-full bg-amber-400/20" />
            <div className="pointer-events-none absolute -left-3 -bottom-3 w-8 h-8 rounded-full border border-orange-300/50" />
            <p className="relative z-10 text-[10px] sm:text-[11px] font-semibold text-amber-700">
              Đã vào quỹ
            </p>
            <p className="relative z-10 text-xs sm:text-sm font-extrabold text-amber-700 mt-0.5 truncate">
              {formatVND(totalFundsAmount)}
            </p>
          </div>

          <div
            className={`relative overflow-hidden rounded-2xl border px-2 py-2.5 shadow-xs ${unallocatedBalance < 0
              ? "bg-gradient-to-br from-rose-50 via-rose-50/50 to-pink-100/80 border-rose-200/90"
              : "bg-gradient-to-br from-emerald-50 via-emerald-50/50 to-teal-100/80 border-emerald-200/90"
              }`}
          >
            <div
              className={`pointer-events-none absolute -right-3 -top-3 w-10 h-10 rounded-full ${unallocatedBalance < 0 ? "bg-rose-400/20" : "bg-emerald-400/20"
                }`}
            />
            <div
              className={`pointer-events-none absolute -left-3 -bottom-3 w-8 h-8 rounded-full border ${unallocatedBalance < 0 ? "border-rose-300/50" : "border-teal-300/50"
                }`}
            />
            <p
              className={`relative z-10 text-[10px] sm:text-[11px] font-semibold ${unallocatedBalance < 0 ? "text-rose-600" : "text-emerald-700"
                }`}
            >
              Khả dụng
            </p>
            <p
              className={`relative z-10 text-xs sm:text-sm font-extrabold mt-0.5 truncate ${unallocatedBalance < 0 ? "text-rose-600" : "text-emerald-700"
                }`}
            >
              {formatVND(unallocatedBalance)}
            </p>
          </div>
        </div>

        {loadingFunds ? (
          <LoadingState compact label="Đang tải danh sách quỹ..." />
        ) : moneyFunds.length === 0 ? (
          <div className="py-10 px-4 rounded-2xl bg-white border border-slate-200/80 flex flex-col items-center justify-center gap-3 text-center text-slate-400">
            <i className="fi fi-rr-sack-dollar text-3xl leading-none text-amber-400" />
            <p className="text-sm">
              Chưa có quỹ nào. Bấm <strong>Tạo quỹ</strong> để thêm hũ tiền cho gia đình.
            </p>
          </div>
        ) : (
          <div
            ref={fundsListRef}
            className={`flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1 -mr-1 pb-1 ${
              draggingFundId ? "select-none" : ""
            }`}
          >
            {orderedFunds.map((fund) => {
              const theme = FUND_THEMES[getFundThemeIndex(fund)];
              const isDragging = draggingFundId === fund.id;
              const sharePct =
                totalFundsAmount > 0
                  ? Math.round((fund.amount / totalFundsAmount) * 100)
                  : 0;

              return (
                <div
                  key={fund.id}
                  data-fund-id={fund.id}
                  onPointerDown={(e) => handleFundPointerDown(e, fund.id)}
                  onContextMenu={(e) => {
                    if (draggingFundId || dragStateRef.current?.active) e.preventDefault();
                  }}
                  className={`relative transition-all duration-150 select-none ${
                    moneyFunds.length > 1 && onReorderFunds
                      ? draggingFundId
                        ? "cursor-grabbing"
                        : "cursor-grab"
                      : ""
                  }`}
                >
                  {isDragging && (
                    <div
                      className="pointer-events-none absolute inset-0 z-10 rounded-2xl border-2 border-dashed border-brand-400 bg-brand-50/55 flex items-center justify-center gap-1.5 text-xs font-semibold text-brand-600"
                    >
                      <i className="fi fi-rr-arrow-down text-xs" />
                      <span>Thả vào vị trí này</span>
                    </div>
                  )}
                  <div className={isDragging ? "opacity-0 pointer-events-none" : ""}>
                <SwipeableRow
                  disabled={Boolean(draggingFundId)}
                  isOpen={openSwipedFundId === fund.id}
                  onOpenChange={(open) => setOpenSwipedFundId(open ? fund.id : null)}
                  onImmediateDelete={async () => {
                    await onDeleteFund?.(fund.id);
                    setOpenSwipedFundId((prev) => (prev === fund.id ? null : prev));
                  }}
                  deleteAriaLabel="Xóa quỹ ngay"
                  containerClassName={`rounded-2xl border border-l-4 ${theme.border} shadow-sm bg-white`}
                  contentClassName="relative px-3 py-2.5 bg-white space-y-2"
                >
                  {/* Nền màu + chi tiết cách điệu nền card (phủ trên nền trắng đục để không lộ nút Xóa bên dưới) */}
                  <div className={`pointer-events-none absolute inset-0 overflow-hidden ${theme.cardBg}`}>
                    <div className={`absolute -right-5 -top-5 w-20 h-20 rounded-full ${theme.blob1}`} />
                    <div className={`absolute -left-5 -bottom-5 w-14 h-14 rounded-full ${theme.blob2}`} />
                    <div className={`absolute right-14 -bottom-3 w-10 h-10 rounded-full border ${theme.accentRing}`} />
                    <div className={`absolute right-28 top-1.5 w-5 h-5 rounded-md rotate-12 border ${theme.accentRing} ${theme.blob1}`} />
                  </div>

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl bg-gradient-to-tr ${theme.iconBg} text-white shadow-xs flex items-center justify-center shrink-0`}
                      >
                        <i className="fi fi-rr-sack-dollar text-sm" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h4 className="font-bold text-slate-900 text-sm truncate">
                            {fund.name}
                          </h4>
                          {totalFundsAmount > 0 && (
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${theme.badge}`}
                            >
                              {sharePct}%
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs truncate">
                          <span className={`font-extrabold ${theme.amountText}`}>
                            {formatVND(fund.amount)}
                          </span>
                          {(fund.note || fund.createdByName || fund.updatedByName) && (
                            <span className="text-[11px] text-slate-400 truncate">
                              · {fund.note || fund.updatedByName || fund.createdByName}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={availableToAllocate <= 0}
                        onClick={() => {
                          setAdjustFundId(fund.id);
                          setAdjustMode("add");
                          setAdjustAmount("");
                        }}
                        title="Thêm vào quỹ"
                        aria-label="Thêm vào quỹ"
                        className="w-7 h-7 rounded-lg flex items-center justify-center transition-all active:scale-95 disabled:opacity-40 disabled:pointer-events-none bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                      >
                        <i className="fi fi-rr-plus-small text-sm leading-none" />
                      </button>
                      <button
                        type="button"
                        disabled={fund.amount <= 0}
                        onClick={() => {
                          setAdjustFundId(fund.id);
                          setAdjustMode("subtract");
                          setAdjustAmount("");
                        }}
                        title="Bớt từ quỹ"
                        aria-label="Bớt từ quỹ"
                        className="w-7 h-7 rounded-lg flex items-center justify-center transition-all active:scale-95 disabled:opacity-40 disabled:pointer-events-none bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
                      >
                        <i className="fi fi-rr-minus-small text-sm leading-none" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryFundId(fund.id)}
                        title="Lịch sử biến động quỹ"
                        aria-label="Lịch sử biến động quỹ"
                        className="w-7 h-7 rounded-lg flex items-center justify-center transition-all active:scale-95 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200"
                      >
                        <i className="fi fi-rr-time-past text-xs leading-none" />
                      </button>
                      <ActionMenu
                        onEdit={() => {
                          setEditingFundId(fund.id);
                          setFundName(fund.name);
                          setFundNote(fund.note || "");
                          setShowFundForm(true);
                        }}
                        onDelete={() => setConfirmDeleteFund(fund)}
                      />
                    </div>
                  </div>

                  {/* Thanh tỷ trọng quỹ */}
                  <div className="relative z-10 w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${theme.bar} transition-all duration-300`}
                      style={{ width: `${sharePct}%` }}
                    />
                  </div>
                </SwipeableRow>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Card nổi theo con trỏ / ngón tay khi kéo thả sắp xếp quỹ */}
      {draggingFund &&
        dragGhost &&
        typeof document !== "undefined" &&
        (() => {
          const theme = FUND_THEMES[getFundThemeIndex(draggingFund)];
          const sharePct =
            totalFundsAmount > 0
              ? Math.round((draggingFund.amount / totalFundsAmount) * 100)
              : 0;
          return createPortal(
            <div
              className={`pointer-events-none fixed z-[120] rounded-2xl border border-l-4 ${theme.border} bg-white shadow-2xl ring-2 ring-brand-400/60 overflow-hidden px-3 py-2.5 space-y-2 scale-[1.02]`}
              style={{
                top: dragGhost.clientY - dragGhost.offsetY,
                left: dragGhost.left,
                width: dragGhost.width,
              }}
            >
              <div className={`pointer-events-none absolute inset-0 overflow-hidden ${theme.cardBg}`}>
                <div className={`absolute -right-5 -top-5 w-20 h-20 rounded-full ${theme.blob1}`} />
                <div className={`absolute -left-5 -bottom-5 w-14 h-14 rounded-full ${theme.blob2}`} />
              </div>
              <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl bg-gradient-to-tr ${theme.iconBg} text-white shadow-xs flex items-center justify-center shrink-0`}
                >
                  <i className="fi fi-rr-sack-dollar text-sm" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h4 className="font-bold text-slate-900 text-sm truncate">
                      {draggingFund.name}
                    </h4>
                    {totalFundsAmount > 0 && (
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${theme.badge}`}>
                        {sharePct}%
                      </span>
                    )}
                  </div>
                  <p className={`text-xs font-extrabold ${theme.amountText}`}>
                    {formatVND(draggingFund.amount)}
                  </p>
                </div>
              </div>
              <div className="relative z-10 w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${theme.bar}`}
                  style={{ width: `${sharePct}%` }}
                />
              </div>
            </div>,
            document.body
          );
        })()}

      {/* Popup Lịch sử biến động Quỹ */}
      <Modal
        open={showFundsModal && Boolean(historyFundTarget)}
        onClose={() => setHistoryFundId(null)}
        size="md"
        zIndex={95}
        headerClassName="bg-gradient-to-r from-amber-50/70 via-white to-orange-50/50"
        customHeader={
          historyFundTarget && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <i className="fi fi-rr-time-past text-base" />
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-slate-900 text-base truncate">
                  Lịch sử quỹ
                </h4>
                <p className="text-xs text-slate-500 truncate">
                  {historyFundTarget.name} · Hiện có {formatVND(historyFundTarget.amount)}
                </p>
              </div>
            </div>
          )
        }
      >
        {historyFundTarget && (
          !historyFundTarget.history || historyFundTarget.history.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-sm">
              Chưa có lịch sử biến động nào cho quỹ này.
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 -mx-1 px-1">
              {historyFundTarget.history.map((item) => {
                const isAdd = item.action === "add";
                const isSpend = item.action === "spend";
                const isCreate = item.action === "create";
                const actionLabel = isCreate
                  ? "Tạo quỹ"
                  : isAdd
                    ? "Thêm vào quỹ"
                    : isSpend
                      ? "Chi từ quỹ"
                      : "Rút khỏi quỹ";
                const sign = isAdd ? "+" : isCreate ? "" : "-";
                return (
                  <div
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${isAdd
                            ? "bg-emerald-100 text-emerald-700"
                            : isCreate
                              ? "bg-slate-100 text-slate-700"
                              : "bg-rose-100 text-rose-700"
                            }`}
                        >
                          {actionLabel}
                        </span>
                        <span className="font-semibold text-slate-700 truncate">
                          {item.actorName}
                        </span>
                      </div>
                      {item.note && (
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {item.note}
                        </p>
                      )}
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {new Date(item.createdAt).toLocaleString("vi-VN")}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-extrabold ${isAdd
                          ? "text-emerald-600"
                          : isCreate
                            ? "text-slate-700"
                            : "text-rose-600"
                          }`}
                      >
                        {sign}
                        {formatVND(item.amount)}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Còn: {formatVND(item.balanceAfter)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}
      </Modal>

      {/* Popup Thêm / Bớt tiền vào quỹ */}
      <Modal
        open={showFundsModal && Boolean(adjustingFundTarget)}
        onClose={() => {
          setAdjustFundId(null);
          setAdjustAmount("");
        }}
        size="sm"
        zIndex={95}
        headerClassName={
          adjustMode === "add"
            ? "bg-gradient-to-r from-emerald-50/70 via-white to-teal-50/50"
            : "bg-gradient-to-r from-rose-50/70 via-white to-orange-50/50"
        }
        customHeader={
          adjustingFundTarget && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${adjustMode === "add"
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-rose-100 text-rose-700"
                  }`}
              >
                <i
                  className={`fi ${adjustMode === "add" ? "fi-rr-plus-small" : "fi-rr-minus-small"} text-base`}
                />
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-slate-900 text-base truncate">
                  {adjustMode === "add" ? "Thêm vào quỹ" : "Bớt từ quỹ"}
                </h4>
                <p className="text-xs text-slate-500 truncate">{adjustingFundTarget.name}</p>
              </div>
            </div>
          )
        }
      >
        {adjustingFundTarget && (() => {
          const numericAdjust = Number(adjustAmount.replace(/\D/g, "")) || 0;
          const maxAllowed =
            adjustMode === "add" ? availableToAllocate : adjustingFundTarget.amount;
          const isOverLimit = numericAdjust > maxAllowed;

          return (
            <form onSubmit={handleConfirmAdjustFund} className="space-y-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">
                  {adjustMode === "add" ? "Khả dụng phân bổ" : "Số dư quỹ hiện tại"}
                </span>
                <span
                  className={`font-extrabold ${adjustMode === "add" ? "text-emerald-600" : "text-amber-600"
                    }`}
                >
                  {formatVND(maxAllowed)}
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-600">
                    Số tiền (VNĐ)
                  </label>
                  {maxAllowed > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setAdjustAmount(new Intl.NumberFormat("vi-VN").format(maxAllowed))
                      }
                      className="text-xs font-bold text-amber-700 hover:text-amber-800"
                    >
                      Dùng tối đa
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  autoFocus
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(formatNumericInput(e.target.value))}
                  placeholder={
                    adjustMode === "add"
                      ? "Nhập số tiền thêm..."
                      : "Nhập số tiền rút..."
                  }
                  className={`app-input text-base font-bold ${isOverLimit ? "!border-rose-400 !ring-rose-200" : ""
                    }`}
                />
                {isOverLimit && (
                  <p className="text-[11px] font-semibold text-rose-600 mt-1.5">
                    {adjustMode === "add"
                      ? `Không được vượt quá ngân sách dư khả dụng (${formatVND(availableToAllocate)}).`
                      : `Không được vượt quá số dư quỹ (${formatVND(adjustingFundTarget.amount)}).`}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAdjustFundId(null);
                    setAdjustAmount("");
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs sm:text-sm font-semibold text-slate-600 transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={adjustingFund || numericAdjust <= 0 || isOverLimit}
                  className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white disabled:opacity-50 transition-colors ${adjustMode === "add"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-rose-600 hover:bg-rose-700"
                    }`}
                >
                  {adjustingFund ? "Đang lưu..." : "Xác nhận"}
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* Popup Thêm / Sửa quỹ (nằm đè lên modal danh sách quỹ) */}
      <Modal
        open={showFundsModal && showFundForm}
        onClose={resetFundForm}
        size="md"
        zIndex={95}
        headerClassName="bg-gradient-to-r from-amber-50/60 via-white to-orange-50/50"
        customHeader={
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <i className={`fi ${editingFundId ? "fi-rr-edit" : "fi-rr-sack-dollar"} text-base`} />
            </div>
            <h4 className="font-bold text-slate-900 text-base">
              {editingFundId ? "Chỉnh sửa quỹ" : "Tạo quỹ mới"}
            </h4>
          </div>
        }
      >
        <form onSubmit={handleSaveFund} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Tên quỹ
            </label>
            <input
              type="text"
              required
              autoFocus
              value={fundName}
              onChange={(e) => setFundName(e.target.value)}
              placeholder="VD: Quỹ dự phòng, Quỹ du lịch..."
              className="app-input"
            />
          </div>
          {editingFundId && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Ghi chú (tùy chọn)
              </label>
              <input
                type="text"
                value={fundNote}
                onChange={(e) => setFundNote(e.target.value)}
                placeholder="Mục đích sử dụng quỹ..."
                className="app-input"
              />
            </div>
          )}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetFundForm}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs sm:text-sm font-semibold text-slate-600 transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={savingFund || !fundName.trim()}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-bold disabled:opacity-50 transition-colors"
            >
              {savingFund ? "Đang lưu..." : editingFundId ? "Cập nhật" : "Lưu quỹ"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteFund)}
        title="Xác nhận xóa quỹ"
        message={
          confirmDeleteFund
            ? `Bạn có chắc muốn xóa quỹ "${confirmDeleteFund.name}" (${formatVND(confirmDeleteFund.amount)})?`
            : ""
        }
        onCancel={() => setConfirmDeleteFund(null)}
        onConfirm={async () => {
          if (confirmDeleteFund) {
            await onDeleteFund?.(confirmDeleteFund.id);
            setConfirmDeleteFund(null);
          }
        }}
      />
    </div>
  );
}
