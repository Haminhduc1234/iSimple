"use client";

import React, { useMemo, useState } from "react";
import { formatVND, toISODateString } from "@/lib/format";
import { Transaction, TransactionType } from "@/types";

interface ExpenseTrackerViewProps {
  transactions: Transaction[];
  onAddTransaction: (data: Omit<Transaction, "id" | "userId" | "createdAt">) => Promise<void>;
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
  onDeleteTransaction,
}: ExpenseTrackerViewProps) {
  const todayISO = toISODateString(new Date());
  const [selectedMonth, setSelectedMonth] = useState(todayISO.slice(0, 7)); // YYYY-MM
  const [filterType, setFilterType] = useState<"all" | TransactionType>("all");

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount.replace(/[^0-9]/g, ""));
    if (!numericAmount || numericAmount <= 0) return;

    setSubmitting(true);
    try {
      await onAddTransaction({
        type,
        amount: numericAmount,
        category,
        date,
        note: note.trim(),
      });
      setAmount("");
      setNote("");
    } finally {
      setSubmitting(false);
    }
  };

  const monthlyTransactions = useMemo(() => {
    return transactions
      .filter((t) => t.date.startsWith(selectedMonth))
      .filter((t) => (filterType === "all" ? true : t.type === filterType))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [transactions, selectedMonth, filterType]);

  const summary = useMemo(() => {
    const allInMonth = transactions.filter((t) => t.date.startsWith(selectedMonth));
    const income = allInMonth
      .filter((t) => t.type === "income")
      .reduce((acc, t) => acc + t.amount, 0);
    const expense = allInMonth
      .filter((t) => t.type === "expense")
      .reduce((acc, t) => acc + t.amount, 0);

    const byCategory: Record<string, number> = {};
    allInMonth
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        byCategory[t.category] = (byCategory[t.category] || 0) + t.amount;
      });

    const topCategories = Object.entries(byCategory)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return { income, expense, balance: income - expense, topCategories };
  }, [transactions, selectedMonth]);

  // Nhóm giao dịch theo ngày
  const groupedByDate = useMemo(() => {
    const groups: Record<string, Transaction[]> = {};
    monthlyTransactions.forEach((tx) => {
      if (!groups[tx.date]) groups[tx.date] = [];
      groups[tx.date].push(tx);
    });
    return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]));
  }, [monthlyTransactions]);

  const categories = type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  return (
    <div className="space-y-6">
      {/* Header & Month Picker */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Quản lý Thu Chi</h2>
          <p className="text-sm text-slate-500">
            Ghi chép thu chi hàng ngày, tự động đồng bộ & thống kê theo tháng
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-500">Tháng:</label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
      </div>

      {/* 3 Cards Tổng hợp */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft">
          <p className="text-xs font-semibold text-slate-500 uppercase">Tổng Thu</p>
          <p className="text-2xl font-bold text-emerald-600 mt-2">+{formatVND(summary.income)}</p>
        </div>
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft">
          <p className="text-xs font-semibold text-slate-500 uppercase">Tổng Chi</p>
          <p className="text-2xl font-bold text-rose-600 mt-2">-{formatVND(summary.expense)}</p>
        </div>
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft">
          <p className="text-xs font-semibold text-slate-500 uppercase">Số dư còn lại</p>
          <p
            className={`text-2xl font-bold mt-2 ${
              summary.balance >= 0 ? "text-slate-900" : "text-lunar-600"
            }`}
          >
            {formatVND(summary.balance)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Cột trái: Form thêm mới & Biểu đồ danh mục */}
        <div className="space-y-5">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft space-y-4"
          >
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <i className="fi fi-rr-add text-brand-600" />
              <span>Thêm giao dịch mới</span>
            </h3>

            {/* Toggle Thu / Chi */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-2xl">
              <button
                type="button"
                onClick={() => handleTypeChange("expense")}
                className={`py-2 rounded-xl text-xs font-bold transition-all ${
                  type === "expense"
                    ? "bg-rose-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Khoản Chi (-)
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange("income")}
                className={`py-2 rounded-xl text-xs font-bold transition-all ${
                  type === "income"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Khoản Thu (+)
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Số tiền (VNĐ)</label>
              <input
                type="number"
                min={1000}
                step={1000}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="VD: 50000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Danh mục</label>
              <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 gap-2">
                {categories.map((cat) => {
                  const selected = category === cat.name;
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => setCategory(cat.name)}
                      className={`p-2 rounded-xl border text-xs flex flex-col items-center gap-1 transition-all ${
                        selected
                          ? "border-brand-600 bg-brand-50 text-brand-700 font-semibold"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <i className={`fi ${cat.icon} text-base`} />
                      <span className="truncate w-full text-center text-[11px]">{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ngày</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ghi chú</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Chi tiết..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm transition-colors disabled:opacity-60"
            >
              {submitting ? "Đang lưu..." : "Lưu giao dịch"}
            </button>
          </form>

          {/* Top chi tiêu theo danh mục */}
          {summary.topCategories.length > 0 && (
            <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft">
              <h4 className="font-semibold text-slate-900 text-sm mb-4 flex items-center gap-2">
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
        <div className="lg:col-span-2 bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <h3 className="font-bold text-slate-900 text-base">
              Lịch sử giao dịch ({monthlyTransactions.length})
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
              <p className="text-sm">Chưa có giao dịch nào trong tháng này.</p>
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
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`text-sm font-bold ${
                                tx.type === "income" ? "text-emerald-600" : "text-rose-600"
                              }`}
                            >
                              {tx.type === "income" ? "+" : "-"}
                              {formatVND(tx.amount)}
                            </span>
                            <button
                              onClick={() => onDeleteTransaction(tx.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-lunar-600 hover:bg-lunar-50 transition-colors"
                              title="Xóa giao dịch"
                            >
                              <i className="fi fi-rr-trash text-sm" />
                            </button>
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
    </div>
  );
}
