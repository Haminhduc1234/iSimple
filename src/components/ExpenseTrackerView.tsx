"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { formatVND, toISODateString } from "@/lib/format";
import { Transaction, TransactionType } from "@/types";
import ActionMenu from "@/components/ActionMenu";
import ConfirmModal from "@/components/ConfirmModal";
import LoadingState from "@/components/LoadingState";

interface ExpenseTrackerViewProps {
  transactions: Transaction[];
  loadingTx?: boolean;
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
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
}: ExpenseTrackerViewProps) {
  const today = new Date();
  const todayISO = toISODateString(today);
  const [showHistory, setShowHistory] = useState(false);
  const [filterType, setFilterType] = useState<"all" | TransactionType>("all");
  const [filterFromDate, setFilterFromDate] = useState("");
  const [filterToDate, setFilterToDate] = useState("");
  const [filterCreator, setFilterCreator] = useState("all");
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<Transaction | null>(null);

  useEffect(() => {
    if (!detailTx) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailTx(null);
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [detailTx]);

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

  const startEditTx = (tx: Transaction) => {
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

  const summary = useMemo(() => {
    const expense = transactions
      .filter((t) => t.type === "expense")
      .reduce((acc, t) => acc + t.amount, 0);

    const byCategory: Record<string, number> = {};
    transactions
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        byCategory[t.category] = (byCategory[t.category] || 0) + t.amount;
      });

    const topCategories = Object.entries(byCategory)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return { expense, topCategories };
  }, [transactions]);

  // Nhóm giao dịch theo ngày
  const groupedByDate = useMemo(() => {
    const groups: Record<string, Transaction[]> = {};
    filteredTransactions.forEach((tx) => {
      if (!groups[tx.date]) groups[tx.date] = [];
      groups[tx.date].push(tx);
    });
    return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredTransactions]);

  const categories = type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Cột trái: Form thêm mới & Biểu đồ danh mục (rộng hơn phần lịch sử trên desktop) */}
        <div className="lg:col-span-3 space-y-5">
          <form
            onSubmit={handleSubmit}
            className="relative overflow-hidden app-card bg-gradient-to-tr from-brand-50/50 via-white to-sky-50/50 p-5 space-y-4"
          >
            <div className="pointer-events-none absolute -left-10 -bottom-10 w-40 h-40 rounded-full bg-sky-400/15" />
            <div className="pointer-events-none absolute right-6 -top-8 w-24 h-24 rounded-full border border-brand-200/50" />
            <div className="pointer-events-none absolute right-4 bottom-16 w-10 h-10 rounded-2xl rotate-12 bg-indigo-300/15" />
            <div className="relative z-10 !mt-0 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <i className={`fi ${editingTxId ? "fi-rr-edit" : "fi-rr-add"} text-brand-600`} />
                <span>{editingTxId ? "Sửa giao dịch" : "Thêm giao dịch"}</span>
              </h3>
              {editingTxId && (
                <button
                  type="button"
                  onClick={cancelEditTx}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Hủy
                </button>
              )}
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
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Số tiền (VNĐ)</label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={amount}
                onChange={handleAmountChange}
                placeholder="VD: 50.000"
                className="app-input text-lg font-bold"
              />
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
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Ngày</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="app-input"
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

            <button
              type="submit"
              disabled={submitting}
              className="app-btn-primary"
            >
              {submitting ? "Đang lưu..." : editingTxId ? "Cập nhật giao dịch" : "Lưu giao dịch"}
            </button>
          </form>

          {/* Top chi tiêu theo danh mục */}
          {(loadingTx || summary.topCategories.length > 0) && (
            <div className="relative overflow-hidden app-card bg-gradient-to-bl from-rose-50/55 via-white to-amber-50/45 p-5">
              <div className="pointer-events-none absolute -left-8 -top-8 w-28 h-28 rounded-full bg-rose-400/15" />
              <div className="pointer-events-none absolute right-4 -bottom-6 w-20 h-20 rounded-2xl rotate-45 bg-amber-300/15" />
              <h4 className="relative z-10 font-semibold text-slate-900 text-sm mb-4 flex items-center gap-2">
                <i className="fi fi-rr-chart-pie-alt text-brand-600" />
                <span>Cơ cấu chi tiêu tháng</span>
              </h4>
              {loadingTx ? (
                <LoadingState compact label="Đang tải cơ cấu chi tiêu..." />
              ) : (
              <div className="space-y-3">
                {summary.topCategories.map(([catName, catAmount]) => {
                  const pct = summary.expense > 0 ? Math.round((catAmount / summary.expense) * 100) : 0;
                  return (
                    <div key={catName}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700">{catName}</span>
                        <span className="font-semibold text-slate-900">
                          {formatVND(catAmount)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-brand-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          )}
        </div>

        {/* Cột phải: Nút Xem lịch sử (mặc định ẩn) + Panel Lịch sử giao dịch có Lọc & Export */}
        <div className="lg:col-span-2 space-y-4">
          {!showHistory ? (
            <button
              type="button"
              onClick={() => setShowHistory(true)}
              className="w-full app-card bg-gradient-to-r from-white via-emerald-50/40 to-teal-50/50 hover:from-emerald-50/40 hover:to-teal-50/70 p-5 flex items-center justify-between gap-3 transition-all active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <i className="fi fi-rr-time-past text-xl" />
                </div>
                <div className="text-left">
                  <p className="font-bold text-slate-900 text-base">Xem lịch sử giao dịch</p>
                  <p className="text-xs text-slate-500">
                    {loadingTx ? "Đang tải..." : `${transactions.length} giao dịch · Lọc & Export`}
                  </p>
                </div>
              </div>
              <span className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold shrink-0">
                Mở xem
              </span>
            </button>
          ) : (
            <div className="relative overflow-hidden app-card bg-gradient-to-br from-emerald-50/40 via-white to-teal-50/45 p-5 sm:p-6 space-y-4">
              <div className="pointer-events-none absolute -right-10 -bottom-10 w-40 h-40 rounded-full bg-teal-400/15" />
              <div className="pointer-events-none absolute left-1/3 -top-8 w-24 h-24 rounded-full border border-emerald-200/50" />

              {/* Header Lịch sử + Nút Export & Ẩn */}
              <div className="relative z-10 !mt-0 flex flex-wrap items-center justify-between gap-2.5">
                <h3 className="font-bold text-slate-900 text-base">
                  Lịch sử giao dịch ({filteredTransactions.length})
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={filteredTransactions.length === 0}
                    onClick={handleExportCsv}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 transition-all"
                  >
                    <i className="fi fi-rr-download text-xs" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHistory(false)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold"
                  >
                    Ẩn
                  </button>
                </div>
              </div>

              {/* Bộ lọc: Khoảng thời gian (chọn nhanh tháng này), Người thêm, Loại Thu/Chi */}
              <div className="relative z-10 p-3.5 rounded-2xl bg-white/85 border border-slate-200/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
                    {(["all", "expense", "income"] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setFilterType(tab)}
                        className={`px-3 py-1.5 rounded-lg transition-colors ${
                          filterType === tab ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                        }`}
                      >
                        {tab === "all" ? "Tất cả" : tab === "expense" ? "Chi" : "Thu"}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleQuickThisMonth}
                      className="px-2.5 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-semibold transition-colors"
                    >
                      Tháng này
                    </button>
                    {(filterFromDate || filterToDate) && (
                      <button
                        type="button"
                        onClick={handleClearDates}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold"
                      >
                        Xóa ngày
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="min-w-0">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Từ ngày
                    </label>
                    <input
                      type="date"
                      value={filterFromDate}
                      onChange={(e) => setFilterFromDate(e.target.value)}
                      className="app-input !min-h-[42px] !py-2 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Đến ngày
                    </label>
                    <input
                      type="date"
                      value={filterToDate}
                      onChange={(e) => setFilterToDate(e.target.value)}
                      className="app-input !min-h-[42px] !py-2 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Người thêm
                    </label>
                    <select
                      value={filterCreator}
                      onChange={(e) => setFilterCreator(e.target.value)}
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
              </div>

              {loadingTx ? (
                <LoadingState label="Đang tải lịch sử giao dịch..." />
              ) : groupedByDate.length === 0 ? (
                <div className="relative z-10 text-center py-12 text-slate-400">
                  <i className="fi fi-rr-receipt text-3xl mb-2 block" />
                  <p className="text-sm">Không có giao dịch nào phù hợp bộ lọc.</p>
                </div>
              ) : (
                <div className="relative z-10 space-y-5">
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

                        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-white/85">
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
          )}
        </div>
      </div>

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
