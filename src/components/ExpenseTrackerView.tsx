"use client";

import React, { useEffect, useMemo, useState } from "react";
import { formatVND, toISODateString } from "@/lib/format";
import { ParsedVoiceTransaction } from "@/lib/voiceParser";
import { useVoiceTransaction } from "@/hooks/useVoiceTransaction";
import { Transaction, TransactionType } from "@/types";
import ActionMenu from "@/components/ActionMenu";
import ConfirmModal from "@/components/ConfirmModal";
import DateInput from "@/components/DateInput";
import LoadingState from "@/components/LoadingState";
import Modal from "@/components/Modal";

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
  const [cachedDetailTx, setCachedDetailTx] = useState<Transaction | null>(null);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<Transaction | null>(null);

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
  const [voiceFeedback, setVoiceFeedback] = useState<{
    variant: "success" | "info" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!voiceFeedback) return;
    const timer = window.setTimeout(() => setVoiceFeedback(null), 5000);
    return () => window.clearTimeout(timer);
  }, [voiceFeedback]);

  const handleVoiceParsed = async (parsed: ParsedVoiceTransaction) => {
    const validCategories =
      parsed.type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const matchedCategory = validCategories.some((c) => c.name === parsed.category)
      ? parsed.category
      : "";

    // Tự động lưu ngay nếu không ở chế độ sửa và đã nhận diện đủ Số tiền + Danh mục
    if (!editingTxId && parsed.amount > 0 && matchedCategory) {
      setSubmitting(true);
      try {
        await onAddTransaction({
          type: parsed.type,
          amount: parsed.amount,
          category: matchedCategory,
          date: parsed.date || todayISO,
          note: parsed.note.trim(),
        });
        setType(parsed.type);
        setCategory(matchedCategory);
        setAmount("");
        setNote("");
        setDate(todayISO);
        setVoiceFeedback({
          variant: "success",
          text: `Đã tự động lưu: ${parsed.type === "income" ? "Thu" : "Chi"} ${formatVND(
            parsed.amount
          )} • ${matchedCategory}${parsed.note ? ` (${parsed.note})` : ""}`,
        });
      } catch {
        setType(parsed.type);
        setCategory(matchedCategory);
        setAmount(new Intl.NumberFormat("vi-VN").format(parsed.amount));
        setDate(parsed.date || todayISO);
        setNote(parsed.note);
        setVoiceFeedback({
          variant: "error",
          text: "Không thể tự động lưu giao dịch. Vui lòng thử bấm Lưu lại.",
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Thiếu Số tiền hoặc Danh mục (hoặc đang sửa): điền sẵn vào form để kiểm tra
    setType(parsed.type);
    if (matchedCategory) {
      setCategory(matchedCategory);
    }
    if (parsed.amount > 0) {
      setAmount(new Intl.NumberFormat("vi-VN").format(parsed.amount));
    }
    if (parsed.date) {
      setDate(parsed.date);
    }
    if (parsed.note) {
      setNote(parsed.note);
    }
    setVoiceFeedback({
      variant: "info",
      text:
        parsed.amount <= 0
          ? "Chưa nghe rõ số tiền. Đã điền nội dung, bạn nhập thêm số tiền rồi bấm Lưu nhé."
          : "Chưa xác định được danh mục. Bạn chọn danh mục rồi bấm Lưu nhé.",
    });
  };

  const {
    status: voiceStatus,
    mode: voiceMode,
    liveTranscript,
    error: voiceError,
    startListening,
    stopListening,
    cancelListening,
    clearError: clearVoiceError,
  } = useVoiceTransaction({
    todayISO,
    onResult: (parsed) => {
      void handleVoiceParsed(parsed);
    },
  });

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
      <Modal
        open={showHistory}
        onClose={() => setShowHistory(false)}
        size="lg"
        zIndex={90}
        headerClassName="bg-gradient-to-r from-emerald-50/50 via-white to-teal-50/50 !p-3.5 sm:!p-5 !items-center"
        bodyClassName="!p-0"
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
                    <div
                      key={tx.id}
                      onClick={() => setDetailTx(tx)}
                      className="cursor-pointer px-3.5 py-2 sm:px-5 sm:py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors"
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
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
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

      {voiceMode !== "unsupported" && (
        <div className="fixed bottom-[40px] right-4 sm:right-6 z-40 flex flex-col items-end gap-2.5 pointer-events-none">
          {(voiceStatus !== "idle" || voiceError || voiceFeedback) && (
            <div className="pointer-events-auto w-72 sm:w-80 max-w-[calc(100vw-2rem)]">
              {voiceStatus === "listening" && (
                <div className="p-3.5 rounded-2xl bg-white/95 backdrop-blur-md border border-rose-200 shadow-xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex items-end gap-0.5 h-4 shrink-0" aria-hidden="true">
                        <span className="w-1 h-2 bg-rose-500 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                        <span className="w-1 h-4 bg-rose-600 rounded-full animate-bounce" style={{ animationDelay: "120ms" }} />
                        <span className="w-1 h-2.5 bg-rose-500 rounded-full animate-bounce" style={{ animationDelay: "240ms" }} />
                        <span className="w-1 h-3.5 bg-rose-600 rounded-full animate-bounce" style={{ animationDelay: "360ms" }} />
                      </span>
                      <span className="text-xs font-bold text-rose-700 truncate">
                        Đang nghe...
                      </span>
                    </div>
                    <span className="text-[10px] font-medium text-slate-400 shrink-0">
                      Tự dừng khi xong
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 bg-rose-50/70 rounded-xl px-2.5 py-2 min-h-[34px] flex items-center">
                    {liveTranscript ? (
                      <span className="italic">&ldquo;{liveTranscript}&rdquo;</span>
                    ) : (
                      <span className="text-slate-400">
                        VD: &ldquo;Ăn phở 45k&rdquo;, &ldquo;Nhận lương 15 triệu&rdquo;
                      </span>
                    )}
                  </p>

                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={cancelListening}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold transition-colors"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={stopListening}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
                    >
                      <i className="fi fi-sr-stop text-[10px]" />
                      <span>Dừng</span>
                    </button>
                  </div>
                </div>
              )}

              {voiceStatus === "processing" && (
                <div className="p-3 rounded-2xl bg-white/95 backdrop-blur-md border border-brand-200 shadow-xl text-xs font-semibold text-brand-700 flex items-center gap-2">
                  <i className="fi fi-rr-spinner animate-spin text-sm" />
                  <span>Đang phân tích giọng nói...</span>
                </div>
              )}

              {voiceStatus === "idle" && (voiceError || voiceFeedback) && (
                <div
                  className={`p-3 rounded-2xl border shadow-xl text-xs font-semibold flex items-start justify-between gap-2 backdrop-blur-md ${voiceError || voiceFeedback?.variant === "error"
                    ? "bg-rose-50/95 border-rose-200 text-rose-700"
                    : voiceFeedback?.variant === "success"
                      ? "bg-emerald-50/95 border-emerald-200 text-emerald-700"
                      : "bg-amber-50/95 border-amber-200 text-amber-800"
                    }`}
                >
                  <span className="leading-relaxed">{voiceError || voiceFeedback?.text}</span>
                  <button
                    type="button"
                    onClick={() => {
                      clearVoiceError();
                      setVoiceFeedback(null);
                    }}
                    aria-label="Đóng thông báo"
                    className="shrink-0 opacity-70 hover:opacity-100 mt-0.5"
                  >
                    <i className="fi fi-rr-cross-small text-sm leading-none" />
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="pointer-events-auto relative">
            {voiceStatus === "listening" && (
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-rose-500/40 animate-ping"
              />
            )}
            <button
              type="button"
              disabled={submitting || voiceStatus === "processing"}
              onClick={() => {
                setVoiceFeedback(null);
                clearVoiceError();
                if (voiceStatus === "listening") {
                  stopListening();
                } else {
                  void startListening();
                }
              }}
              title={
                voiceStatus === "listening"
                  ? "Dừng nghe và phân tích"
                  : "Nhập nhanh bằng giọng nói"
              }
              aria-label={
                voiceStatus === "listening"
                  ? "Dừng nghe và phân tích"
                  : "Nhập nhanh bằng giọng nói"
              }
              className={`relative w-14 h-14 rounded-full active:scale-95 text-white ring-4 ring-white/90 flex items-center justify-center transition-all disabled:opacity-50 ${voiceStatus === "listening"
                ? "bg-rose-600 hover:bg-rose-700 shadow-[0_10px_24px_-4px_rgba(225,29,72,0.55)]"
                : "bg-gradient-to-tr from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 shadow-[0_10px_24px_-4px_rgba(16,185,129,0.5)]"
                }`}
            >
              <i
                className={`fi ${voiceStatus === "processing"
                  ? "fi-rr-spinner animate-spin"
                  : voiceStatus === "listening"
                    ? "fi-sr-stop"
                    : "fi-rr-microphone"
                  } text-xl leading-none`}
              />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
