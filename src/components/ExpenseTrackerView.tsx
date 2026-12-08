"use client";

import React, { useMemo, useState } from "react";
import { formatVND, toISODateString } from "@/lib/format";
import { Transaction, TransactionType } from "@/types";
import ActionMenu from "@/components/ActionMenu";
import ConfirmModal from "@/components/ConfirmModal";

interface ExpenseTrackerViewProps {
  transactions: Transaction[];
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
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
}: ExpenseTrackerViewProps) {
  const todayISO = toISODateString(new Date());
  const [filterType, setFilterType] = useState<"all" | TransactionType>("all");
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<Transaction | null>(null);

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

  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((t) => (filterType === "all" ? true : t.type === filterType))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [transactions, filterType]);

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
          {summary.topCategories.length > 0 && (
            <div className="relative overflow-hidden app-card bg-gradient-to-bl from-rose-50/55 via-white to-amber-50/45 p-5">
              <div className="pointer-events-none absolute -left-8 -top-8 w-28 h-28 rounded-full bg-rose-400/15" />
              <div className="pointer-events-none absolute right-4 -bottom-6 w-20 h-20 rounded-2xl rotate-45 bg-amber-300/15" />
              <h4 className="relative z-10 font-semibold text-slate-900 text-sm mb-4 flex items-center gap-2">
                <i className="fi fi-rr-chart-pie-alt text-brand-600" />
                <span>Cơ cấu chi tiêu tháng</span>
              </h4>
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
            </div>
          )}
        </div>

        {/* Cột phải: Danh sách giao dịch theo ngày */}
        <div className="relative overflow-hidden lg:col-span-2 app-card bg-gradient-to-br from-emerald-50/40 via-white to-teal-50/45 p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-10 -bottom-10 w-40 h-40 rounded-full bg-teal-400/15" />
          <div className="pointer-events-none absolute left-1/3 -top-8 w-24 h-24 rounded-full border border-emerald-200/50" />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 mb-5">
            <h3 className="font-bold text-slate-900 text-base">
              Lịch sử giao dịch ({filteredTransactions.length})
            </h3>
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
              {(["all", "expense", "income"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setFilterType(tab)}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    filterType === tab ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                  }`}
                >
                  {tab === "all" ? "Tất cả" : tab === "expense" ? "Chi" : "Thu"}
                </button>
              ))}
            </div>
          </div>

          {groupedByDate.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <i className="fi fi-rr-receipt text-3xl mb-2 block" />
              <p className="text-sm">Chưa có giao dịch nào.</p>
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

                    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-slate-50/40">
                      {items.map((tx) => (
                        <div
                          key={tx.id}
                          className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                tx.type === "income"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              <i className={`fi ${getCategoryIcon(tx.category, tx.type)} text-base`} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {tx.category}
                              </p>
                              <p className="text-xs text-slate-500 truncate">
                                {tx.note || "Không có ghi chú"}
                              </p>
                              {(tx.createdByName || tx.updatedByName) && (
                                <p className="text-[11px] text-slate-400 truncate mt-0.5">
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
