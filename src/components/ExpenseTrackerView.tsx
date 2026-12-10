"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { formatVND, toISODateString } from "@/lib/format";
import { Transaction, TransactionType } from "@/types";
import ActionMenu from "@/components/ActionMenu";
import ConfirmModal from "@/components/ConfirmModal";
import DateInput from "@/components/DateInput";
import LoadingState from "@/components/LoadingState";

interface ExpenseTrackerViewProps {
  transactions: Transaction[];
  loadingTx?: boolean;
  openTransactionId?: string | null;
  onClearOpenTransactionId?: () => void;
  onAddTransaction: (data: Omit<Transaction, "id" | "userId" | "createdAt">) => Promise<void>;
  onUpdateTransaction: (
    id: string,
    data: Partial<Pick<Transaction, "type" | "amount" | "category" | "note" | "date">>
  ) => Promise<void>;
  onDeleteTransaction: (id: string) => Promise<void>;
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

export default function ExpenseTrackerView({
  transactions,
  loadingTx = false,
  openTransactionId,
  onClearOpenTransactionId,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
}: ExpenseTrackerViewProps) {
  const today = new Date();
  const todayISO = toISODateString(today);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayISO = toISODateString(yesterday);
  const [showHistory, setShowHistory] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  const [filterType, setFilterType] = useState<"all" | TransactionType>("all");
  const [filterFromDate, setFilterFromDate] = useState("");
  const [filterToDate, setFilterToDate] = useState("");
  const [filterCreator, setFilterCreator] = useState("all");
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<Transaction | null>(null);

  useEffect(() => {
    if (!openTransactionId) return;
    const found = transactions.find((t) => t.id === openTransactionId);
    if (found) {
      setDetailTx(found);
      onClearOpenTransactionId?.();
    }
  }, [openTransactionId, transactions, onClearOpenTransactionId]);

  useEffect(() => {
    if (!detailTx && !showHistory && !showFilter) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (detailTx) {
        setDetailTx(null);
      } else if (showFilter) {
        setShowFilter(false);
      } else if (!confirmDeleteTx && showHistory) {
        setShowHistory(false);
      }
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [detailTx, showHistory, showFilter, confirmDeleteTx]);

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
  };

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, "");
    if (!digits) {
      setAmount("");
      return;
    }
    setAmount(new Intl.NumberFormat("vi-VN").format(Number(digits)));
  };

  const handleQuickAddAmount = (delta: number) => {
    const current = Number(amount.replace(/\D/g, "")) || 0;
    const next = current + delta;
    setAmount(new Intl.NumberFormat("vi-VN").format(next));
  };

  const quickAmounts =
    type === "expense"
      ? [
          { label: "+20k", value: 20000 },
          { label: "+50k", value: 50000 },
          { label: "+100k", value: 100000 },
          { label: "+200k", value: 200000 },
          { label: "+500k", value: 500000 },
        ]
      : [
          { label: "+500k", value: 500000 },
          { label: "+1tr", value: 1000000 },
          { label: "+2tr", value: 2000000 },
          { label: "+5tr", value: 5000000 },
          { label: "+10tr", value: 10000000 },
        ];

  const recentNotes = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const tx of transactions) {
      if (tx.type !== type || !tx.note) continue;
      const trimmed = tx.note.trim();
      if (!trimmed || seen.has(trimmed.toLowerCase())) continue;
      seen.add(trimmed.toLowerCase());
      list.push(trimmed);
      if (list.length >= 5) break;
    }
    return list;
  }, [transactions, type]);

  const numericAmount = Number(amount.replace(/\D/g, "")) || 0;

  const startEditTx = (tx: Transaction) => {
    setShowHistory(false);
    setEditingTxId(tx.id);
    setType(tx.type);
    setAmount(new Intl.NumberFormat("vi-VN").format(tx.amount));
    setCategory(tx.category);
    setDate(tx.date);
    setNote(tx.note || "");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const cancelEditTx = () => {
    setEditingTxId(null);
    setAmount("");
    setNote("");
    setDate(todayISO);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount.replace(/\D/g, ""));
    if (!numericAmount || numericAmount <= 0) return;

    setSubmitting(true);
    try {
      if (editingTxId) {
        await onUpdateTransaction(editingTxId, {
          type,
          amount: numericAmount,
          category,
          date,
          note: note.trim(),
        });
        setEditingTxId(null);
      } else {
        await onAddTransaction({
          type,
          amount: numericAmount,
          category,
          date,
          note: note.trim(),
        });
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
    <div className="max-w-2xl mx-auto space-y-5">
      <form
        onSubmit={handleSubmit}
        className="relative overflow-hidden app-card bg-gradient-to-tr from-brand-50/50 via-white to-sky-50/50 p-5 space-y-4"
      >
        <div className="pointer-events-none absolute -left-10 -bottom-10 w-40 h-40 rounded-full bg-sky-400/15" />
        <div className="pointer-events-none absolute right-6 -top-8 w-24 h-24 rounded-full border border-brand-200/50" />
        <div className="pointer-events-none absolute right-4 bottom-16 w-10 h-10 rounded-2xl rotate-12 bg-indigo-300/15" />

        <div className="relative z-10 !mt-0 flex items-center justify-between gap-2">
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <i className={`fi ${editingTxId ? "fi-rr-edit" : "fi-rr-add"} text-brand-600`} />
            <span>{editingTxId ? "Sửa giao dịch" : "Thêm giao dịch"}</span>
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
              onClick={() => setShowHistory(true)}
              title="Lịch sử giao dịch"
              aria-label="Lịch sử giao dịch"
              className="w-10 h-10 rounded-2xl bg-emerald-50 hover:bg-emerald-100 active:scale-95 text-emerald-700 border border-emerald-200/70 flex items-center justify-center transition-all"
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
                className={`min-h-[46px] rounded-xl text-sm font-bold transition-all ${
                  type === "expense"
                    ? "bg-rose-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Chi
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange("income")}
                className={`min-h-[46px] rounded-xl text-sm font-bold transition-all ${
                  type === "income"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Thu
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-600">Số tiền (VNĐ)</label>
                {amount && (
                  <button
                    type="button"
                    onClick={() => setAmount("")}
                    className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 transition-colors"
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
                  className="app-input !pr-14 text-lg font-bold"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  VNĐ
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {quickAmounts.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleQuickAddAmount(preset.value)}
                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-brand-50 active:scale-95 border border-slate-200 hover:border-brand-200 text-xs font-semibold text-slate-600 hover:text-brand-700 transition-all"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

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
                      className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-2xl border text-xs sm:text-sm flex items-center justify-center gap-2 whitespace-nowrap transition-all active:scale-95 ${
                        selected
                          ? "border-brand-600 bg-brand-50 text-brand-700 font-bold shadow-xs"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <i className={`fi ${cat.icon} text-base`} />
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
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition-colors ${
                        date === todayISO
                          ? "bg-brand-100 text-brand-700"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                      }`}
                    >
                      Hôm nay
                    </button>
                    <button
                      type="button"
                      onClick={() => setDate(yesterdayISO)}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition-colors ${
                        date === yesterdayISO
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
                {recentNotes.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setNote(item)}
                    className={`px-2.5 py-1 rounded-xl border text-xs transition-all active:scale-95 ${
                      note.trim() === item
                        ? "border-brand-300 bg-brand-50 text-brand-700 font-semibold"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || numericAmount <= 0}
              className="app-btn-primary disabled:opacity-50"
            >
              {submitting
                ? "Đang lưu..."
                : editingTxId
                  ? "Cập nhật giao dịch"
                  : type === "expense"
                    ? "Lưu khoản chi"
                    : "Lưu khoản thu"}
            </button>
          </form>

      {/* Popup Lịch sử giao dịch & Bộ lọc */}
      {showHistory &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onClick={() => setShowHistory(false)}
            className="fixed inset-0 !mt-0 z-[90] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden"
            >
              {/* Header Lịch sử + Nút Xóa lọc, Lọc, Export & Đóng */}
              <div className="p-4 sm:p-5 border-b border-slate-100 bg-gradient-to-r from-emerald-50/50 via-white to-teal-50/50 space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <i className="fi fi-rr-time-past text-base" />
                    </div>
                    <h3 className="font-bold text-slate-900 text-base sm:text-lg truncate">
                      Lịch sử giao dịch ({filteredTransactions.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHistory(false)}
                    className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0"
                    aria-label="Đóng"
                  >
                    <i className="fi fi-rr-cross-small text-xl" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95"
                    >
                      <i className="fi fi-rr-cross-circle text-xs" />
                      <span>Xóa lọc</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowFilter(true)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 ${
                      showFilter || hasActiveFilter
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
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 transition-all"
                  >
                    <i className="fi fi-rr-download text-xs" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {/* Nội dung popup: Danh sách giao dịch */}
              <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
                {loadingTx ? (
                  <LoadingState label="Đang tải lịch sử giao dịch..." />
                ) : groupedByDate.length === 0 ? (
                  <div className="text-center py-12 text-slate-400">
                    <i className="fi fi-rr-receipt text-3xl mb-2 block" />
                    <p className="text-sm">Không có giao dịch nào phù hợp bộ lọc.</p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {groupedByDate.map(([dateStr, items]) => {
                      const dayNet = items.reduce(
                        (sum, item) => sum + (item.type === "income" ? item.amount : -item.amount),
                        0
                      );
                      return (
                        <div key={dateStr} className="space-y-2">
                          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 px-1">
                            <span>Ngày {dateStr.split("-").reverse().join("/")}</span>
                            <span className={dayNet >= 0 ? "text-emerald-600" : "text-rose-600"}>
                              {dayNet >= 0 ? "+" : ""}
                              {formatVND(dayNet)}
                            </span>
                          </div>

                          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-white">
                            {items.map((tx) => (
                              <div
                                key={tx.id}
                                onClick={() => setDetailTx(tx)}
                                className="cursor-pointer p-2.5 sm:p-3 flex items-center justify-between gap-2.5 hover:bg-slate-50 transition-colors"
                              >
                                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                                  <div
                                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                      tx.type === "income"
                                        ? "bg-emerald-100 text-emerald-700"
                                        : "bg-rose-100 text-rose-700"
                                    }`}
                                  >
                                    <i className={`fi ${getCategoryIcon(tx.category, tx.type)} text-sm`} />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-sm text-slate-900 truncate">
                                      <span className="font-semibold">{tx.category}</span>
                                      {tx.note && (
                                        <span className="text-slate-500 font-normal"> · {tx.note}</span>
                                      )}
                                    </p>
                                    {(tx.createdByName || tx.updatedByName) && (
                                      <p className="text-[11px] text-slate-400 truncate">
                                        {tx.createdByName ? `Tạo: ${tx.createdByName}` : ""}
                                        {tx.updatedByName ? ` · Sửa: ${tx.updatedByName}` : ""}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span
                                    className={`text-sm font-bold ${
                                      tx.type === "income" ? "text-emerald-600" : "text-rose-600"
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
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Popup Bộ lọc lịch sử giao dịch (nằm đè lên popup lịch sử) */}
      {showHistory &&
        showFilter &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onClick={() => setShowFilter(false)}
            className="fixed inset-0 !mt-0 z-[95] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                    <i className="fi fi-rr-filter text-base" />
                  </div>
                  <h4 className="font-bold text-slate-900 text-base">Bộ lọc giao dịch</h4>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilter(false)}
                  className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0"
                  aria-label="Đóng"
                >
                  <i className="fi fi-rr-cross-small text-xl" />
                </button>
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
                  {(["all", "expense", "income"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilterType(tab)}
                      className={`py-2 rounded-lg transition-colors ${
                        filterType === tab ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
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
            </div>
          </div>,
          document.body
        )}

      {/* Popup Chi tiết giao dịch */}
      {detailTx &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onClick={() => setDetailTx(null)}
            className="fixed inset-0 !mt-0 z-[95] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                      detailTx.type === "income"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    <i className={`fi ${getCategoryIcon(detailTx.category, detailTx.type)} text-lg`} />
                  </div>
                  <div className="min-w-0">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        detailTx.type === "income"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {detailTx.type === "income" ? "Khoản Thu" : "Khoản Chi"}
                    </span>
                    <h4 className="font-bold text-slate-900 text-base mt-1 truncate">
                      {detailTx.category}
                    </h4>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailTx(null)}
                  className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0"
                  aria-label="Đóng"
                >
                  <i className="fi fi-rr-cross-small text-xl" />
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 text-center">
                <p className="text-xs font-semibold text-slate-500 uppercase">Số tiền</p>
                <p
                  className={`text-2xl sm:text-3xl font-extrabold mt-1 ${
                    detailTx.type === "income" ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  {detailTx.type === "income" ? "+" : "-"}
                  {formatVND(detailTx.amount)}
                </p>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Ngày giao dịch</span>
                  <span className="font-semibold text-slate-900">
                    {detailTx.date.split("-").reverse().join("/")}
                  </span>
                </div>

                <div className="py-1.5 border-b border-slate-100">
                  <span className="text-slate-500 block mb-1">Ghi chú</span>
                  <p className="font-medium text-slate-800 whitespace-pre-wrap">
                    {detailTx.note || "Không có ghi chú"}
                  </p>
                </div>

                <div className="flex items-center justify-between py-1 text-xs text-slate-500">
                  <span>Người tạo: <strong className="text-slate-800">{detailTx.createdByName || "—"}</strong></span>
                  <span>{new Date(detailTx.createdAt).toLocaleString("vi-VN")}</span>
                </div>

                {detailTx.updatedByName && (
                  <div className="flex items-center justify-between py-1 text-xs text-slate-500">
                    <span>Sửa lần cuối: <strong className="text-slate-800">{detailTx.updatedByName}</strong></span>
                    {detailTx.updatedAt && (
                      <span>{new Date(detailTx.updatedAt).toLocaleString("vi-VN")}</span>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailTx;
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
                    const target = detailTx;
                    setDetailTx(null);
                    setConfirmDeleteTx(target);
                  }}
                  className="min-h-[48px] px-4 py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors"
                >
                  <i className="fi fi-rr-trash text-sm" />
                  <span>Xóa</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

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
    </div>
  );
}
