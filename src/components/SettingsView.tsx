"use client";

import React, { useMemo, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { calculateSavingsInterest, formatVND, toISODateString } from "@/lib/format";
import { Family, SavingsAccount, UserProfile, UserRole } from "@/types";
import ActionMenu from "@/components/ActionMenu";
import ConfirmModal from "@/components/ConfirmModal";
import DateInput from "@/components/DateInput";
import LoadingState from "@/components/LoadingState";
import MaskedAmount from "@/components/MaskedAmount";
import Modal from "@/components/Modal";

interface SettingsViewProps {
  usersList: UserProfile[];
  families: Family[];
  savingsAccounts: SavingsAccount[];
  loadingUsers?: boolean;
  loadingFamilies?: boolean;
  loadingSavings?: boolean;
  onCreateUser: (payload: {
    displayName: string;
    email: string;
    password: string;
    role: UserRole;
  }) => Promise<{ ok: boolean; message: string }>;
  onUpdateUser: (payload: {
    uid: string;
    displayName: string;
    email?: string;
    password?: string;
    role: UserRole;
  }) => Promise<{ ok: boolean; message: string }>;
  onDeleteUser: (uid: string) => Promise<{ ok: boolean; message: string }>;
  onCreateFamily: (payload: {
    name: string;
    memberIds: string[];
  }) => Promise<{ ok: boolean; message: string }>;
  onUpdateFamily: (payload: {
    id: string;
    name: string;
    memberIds: string[];
  }) => Promise<{ ok: boolean; message: string }>;
  onDeleteFamily: (id: string) => Promise<{ ok: boolean; message: string }>;
  onAddSavingsAccount: (
    data: Omit<SavingsAccount, "id" | "userId" | "createdAt" | "createdByName">
  ) => Promise<{ ok: boolean; message: string }>;
  onUpdateSavingsAccount: (
    id: string,
    data: Partial<
      Pick<
        SavingsAccount,
        "name" | "principal" | "annualRate" | "startDate" | "familyId" | "notifyEnabled" | "notifyTime"
      >
    > & { resetNotifyHistory?: boolean }
  ) => Promise<{ ok: boolean; message: string }>;
  onDeleteSavingsAccount: (id: string) => Promise<{ ok: boolean; message: string }>;
  onNotify?: (title: string, body: string, variant?: "info" | "success" | "error") => void;
}

const ROLE_BADGE: Record<UserRole, { label: string; classes: string }> = {
  super_admin: { label: "Super Admin", classes: "bg-purple-100 text-purple-700" },
  admin: { label: "Admin", classes: "bg-brand-100 text-brand-700" },
  member: { label: "Member", classes: "bg-slate-100 text-slate-600" },
};

export default function SettingsView({
  usersList,
  families,
  savingsAccounts,
  loadingUsers = false,
  loadingFamilies = false,
  loadingSavings = false,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onCreateFamily,
  onUpdateFamily,
  onDeleteFamily,
  onAddSavingsAccount,
  onUpdateSavingsAccount,
  onDeleteSavingsAccount,
  onNotify,
}: SettingsViewProps) {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";
  const isAdminOrSuper = user?.role === "admin" || isSuperAdmin;

  // Popup tạo user mới
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("member");
  const [creating, setCreating] = useState(false);

  // Sửa user
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editRole, setEditRole] = useState<UserRole>("member");
  const [savingEdit, setSavingEdit] = useState(false);

  // Popup tạo gia đình (Super Admin)
  const [showCreateFamilyModal, setShowCreateFamilyModal] = useState(false);
  const [familyName, setFamilyName] = useState("");
  const [selectedFamilyMembers, setSelectedFamilyMembers] = useState<string[]>([]);
  const [creatingFamily, setCreatingFamily] = useState(false);

  // Sửa gia đình
  const [editingFamily, setEditingFamily] = useState<Family | null>(null);
  const [editFamilyName, setEditFamilyName] = useState("");
  const [editFamilyMembers, setEditFamilyMembers] = useState<string[]>([]);
  const [savingFamily, setSavingFamily] = useState(false);

  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserProfile | null>(null);
  const [confirmDeleteFamily, setConfirmDeleteFamily] = useState<Family | null>(null);

  const memberFamilyMap = useMemo(() => {
    const map = new Map<string, string>();
    families.forEach((f) => {
      f.memberIds?.forEach((uid) => {
        map.set(uid, f.id);
      });
    });
    return map;
  }, [families]);

  const usersWithoutFamily = useMemo(
    () =>
      usersList.filter(
        (u) => !u.familyId && !memberFamilyMap.has(u.uid)
      ),
    [usersList, memberFamilyMap]
  );

  const editableFamilyUsers = useMemo(() => {
    if (!editingFamily) return [];
    return usersList.filter((u) => {
      const assignedFamilyId = u.familyId || memberFamilyMap.get(u.uid);
      return !assignedFamilyId || assignedFamilyId === editingFamily.id;
    });
  }, [usersList, memberFamilyMap, editingFamily]);

  // Tài khoản tiết kiệm
  const todayISO = toISODateString(new Date());
  const [showSavingsModal, setShowSavingsModal] = useState(false);
  const [editingSavings, setEditingSavings] = useState<SavingsAccount | null>(null);
  const [savingsName, setSavingsName] = useState("");
  const [savingsFamilyId, setSavingsFamilyId] = useState("");
  const [savingsPrincipal, setSavingsPrincipal] = useState("");
  const [savingsRate, setSavingsRate] = useState("");
  const [savingsStartDate, setSavingsStartDate] = useState(todayISO);
  const [savingsNotifyEnabled, setSavingsNotifyEnabled] = useState(false);
  const [savingsNotifyTime, setSavingsNotifyTime] = useState("08:00");
  const [savingSavings, setSavingSavings] = useState(false);
  const [confirmDeleteSavings, setConfirmDeleteSavings] = useState<SavingsAccount | null>(null);
  const [visibleSavingsFields, setVisibleSavingsFields] = useState<Record<string, boolean>>({});
  const [expandedSavingsIds, setExpandedSavingsIds] = useState<Record<string, boolean>>({});

  const toggleSavingsField = (key: string) => {
    setVisibleSavingsFields((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleSavingsExpand = (id: string) => {
    setExpandedSavingsIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!isAdminOrSuper) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-soft text-center max-w-lg mx-auto mt-8">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
          <i className="fi fi-rr-lock text-2xl" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Khu vực dành riêng cho Quản trị viên</h2>
        <p className="text-sm text-slate-500 mt-2">
          Tài khoản hiện tại của bạn đang có quyền <strong>Thành viên (member)</strong> nên không thể truy cập mục Cài đặt hệ thống.
        </p>
      </div>
    );
  }

  const notifyResult = (title: string, res: { ok: boolean; message: string }) => {
    onNotify?.(title, res.message, res.ok ? "success" : "error");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const trimmed = newEmail.trim();
      const fullEmail = trimmed.includes("@") ? trimmed : `${trimmed}@gmail.com`;
      const res = await onCreateUser({
        displayName: newName,
        email: fullEmail,
        password: newPassword,
        role: isSuperAdmin ? newRole : "member",
      });
      notifyResult(res.ok ? "Tạo tài khoản" : "Lỗi tạo tài khoản", res);
      if (res.ok) {
        setNewName("");
        setNewEmail("");
        setNewPassword("");
        setNewRole("member");
        setShowCreateUserModal(false);
      }
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (target: UserProfile) => {
    setEditingUser(target);
    setEditName(target.displayName);
    setEditEmail(target.email);
    setEditPassword("");
    setEditRole(target.role || "member");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingEdit(true);
    try {
      const res = await onUpdateUser({
        uid: editingUser.uid,
        displayName: editName,
        email: editEmail,
        password: editPassword.trim() ? editPassword : undefined,
        role: editRole,
      });
      notifyResult(res.ok ? "Cập nhật tài khoản" : "Lỗi cập nhật", res);
      if (res.ok) {
        setEditingUser(null);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!confirmDeleteUser) return;
    const target = confirmDeleteUser;
    setConfirmDeleteUser(null);
    const res = await onDeleteUser(target.uid);
    notifyResult(res.ok ? "Xóa tài khoản" : "Lỗi xóa tài khoản", res);
  };

  const toggleMemberSelection = (uid: string, list: string[], setter: (v: string[]) => void) => {
    if (list.includes(uid)) {
      setter(list.filter((id) => id !== uid));
    } else {
      setter([...list, uid]);
    }
  };

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!familyName.trim()) return;
    setCreatingFamily(true);
    try {
      const res = await onCreateFamily({ name: familyName, memberIds: selectedFamilyMembers });
      notifyResult(res.ok ? "Tạo gia đình" : "Lỗi tạo gia đình", res);
      if (res.ok) {
        setFamilyName("");
        setSelectedFamilyMembers([]);
        setShowCreateFamilyModal(false);
      }
    } finally {
      setCreatingFamily(false);
    }
  };

  const openEditFamily = (fam: Family) => {
    setEditingFamily(fam);
    setEditFamilyName(fam.name);
    setEditFamilyMembers(fam.memberIds || []);
  };

  const handleSaveFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFamily || !editFamilyName.trim()) return;
    setSavingFamily(true);
    try {
      const res = await onUpdateFamily({
        id: editingFamily.id,
        name: editFamilyName,
        memberIds: editFamilyMembers,
      });
      notifyResult(res.ok ? "Cập nhật gia đình" : "Lỗi cập nhật gia đình", res);
      if (res.ok) setEditingFamily(null);
    } finally {
      setSavingFamily(false);
    }
  };

  const handleConfirmDeleteFamily = async () => {
    if (!confirmDeleteFamily) return;
    const fam = confirmDeleteFamily;
    setConfirmDeleteFamily(null);
    const res = await onDeleteFamily(fam.id);
    notifyResult(res.ok ? "Xóa gia đình" : "Lỗi xóa gia đình", res);
  };

  const handleSavingsPrincipalChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, "");
    if (!digits) {
      setSavingsPrincipal("");
      return;
    }
    setSavingsPrincipal(new Intl.NumberFormat("vi-VN").format(Number(digits)));
  };

  const openCreateSavingsModal = () => {
    setEditingSavings(null);
    setSavingsName("");
    setSavingsFamilyId(user?.familyId || families[0]?.id || "");
    setSavingsPrincipal("");
    setSavingsRate("");
    setSavingsStartDate(todayISO);
    setSavingsNotifyEnabled(false);
    setSavingsNotifyTime("08:00");
    setShowSavingsModal(true);
  };

  const openEditSavingsModal = (acc: SavingsAccount) => {
    setEditingSavings(acc);
    setSavingsName(acc.name || "");
    setSavingsFamilyId(acc.familyId || "");
    setSavingsPrincipal(new Intl.NumberFormat("vi-VN").format(acc.principal));
    setSavingsRate(String(acc.annualRate));
    setSavingsStartDate(acc.startDate);
    setSavingsNotifyEnabled(Boolean(acc.notifyEnabled));
    setSavingsNotifyTime(acc.notifyTime || "08:00");
    setShowSavingsModal(true);
  };

  const handleSaveSavings = async (e: React.FormEvent) => {
    e.preventDefault();
    const principalNum = Number(savingsPrincipal.replace(/\D/g, ""));
    const rateNum = Number(savingsRate);
    if (!principalNum || principalNum <= 0 || Number.isNaN(rateNum) || rateNum < 0 || !savingsStartDate) {
      return;
    }
    setSavingSavings(true);
    try {
      const scheduleChanged = Boolean(
        editingSavings &&
          (Boolean(editingSavings.notifyEnabled) !== savingsNotifyEnabled ||
            (editingSavings.notifyTime || "08:00") !== savingsNotifyTime)
      );
      const res = editingSavings
        ? await onUpdateSavingsAccount(editingSavings.id, {
          name: savingsName,
          principal: principalNum,
          annualRate: rateNum,
          startDate: savingsStartDate,
          familyId: savingsFamilyId,
          notifyEnabled: savingsNotifyEnabled,
          notifyTime: savingsNotifyTime,
          resetNotifyHistory: scheduleChanged,
        })
        : await onAddSavingsAccount({
          name: savingsName,
          principal: principalNum,
          annualRate: rateNum,
          startDate: savingsStartDate,
          familyId: savingsFamilyId || undefined,
          notifyEnabled: savingsNotifyEnabled,
          notifyTime: savingsNotifyTime,
        });
      notifyResult(
        res.ok
          ? editingSavings
            ? "Cập nhật tiết kiệm"
            : "Tạo tài khoản tiết kiệm"
          : "Lỗi tài khoản tiết kiệm",
        res
      );
      if (res.ok) setShowSavingsModal(false);
    } finally {
      setSavingSavings(false);
    }
  };

  const handleConfirmDeleteSavings = async () => {
    if (!confirmDeleteSavings) return;
    const target = confirmDeleteSavings;
    setConfirmDeleteSavings(null);
    const res = await onDeleteSavingsAccount(target.id);
    notifyResult(res.ok ? "Xóa tài khoản tiết kiệm" : "Lỗi xóa tiết kiệm", res);
  };

  const savingsSummary = savingsAccounts.reduce(
    (acc, item) => {
      const calc = calculateSavingsInterest(item.principal, item.annualRate, item.startDate);
      return {
        principal: acc.principal + item.principal,
        dailyInterest: acc.dailyInterest + calc.dailyInterest,
        interest: acc.interest + calc.interest,
        total: acc.total + calc.total,
      };
    },
    { principal: 0, dailyInterest: 0, interest: 0, total: 0 }
  );

  const previewSavingsCalc = calculateSavingsInterest(
    Number(savingsPrincipal.replace(/\D/g, "")) || 0,
    Number(savingsRate) || 0,
    savingsStartDate
  );

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Danh sách tài khoản + Nút mở Popup tạo tài khoản */}
      <div className="relative overflow-hidden app-card bg-gradient-to-tr from-sky-50/40 via-white to-brand-50/40 p-3.5 sm:p-6 space-y-3 sm:space-y-4">
        <div className="pointer-events-none absolute -left-10 -bottom-10 w-36 h-36 rounded-full bg-sky-400/15" />
        <div className="pointer-events-none absolute right-24 -top-6 w-16 h-16 rounded-2xl rotate-12 border border-brand-200/40" />
        <div className="relative z-10 !mt-0 flex items-center justify-between gap-3">
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <i className="fi fi-rr-users-alt text-brand-600" />
            <span>Tài khoản ({usersList.length})</span>
          </h3>
          <button
            type="button"
            onClick={() => setShowCreateUserModal(true)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 active:scale-95 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-all"
          >
            <i className="fi fi-rr-user-add text-xs sm:text-sm" />
            <span>Tạo tài khoản</span>
          </button>
        </div>

        {/* Form Sửa User khi đang chọn */}
        {editingUser && (
          <form
            onSubmit={handleSaveEdit}
            className="p-4 rounded-2xl bg-brand-50/60 border border-brand-200 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-brand-900">
                Chỉnh sửa: {editingUser.displayName}
              </h4>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Hủy
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Họ và tên"
                className="app-input !bg-white"
              />
              <input
                type="email"
                required
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                placeholder="Email"
                className="app-input !bg-white"
              />
              <input
                type="password"
                minLength={6}
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="Mật khẩu mới (bỏ trống nếu giữ)"
                className="app-input !bg-white"
              />
              <select
                value={editRole}
                disabled={!isSuperAdmin || editingUser.role === "super_admin"}
                onChange={(e) => setEditRole(e.target.value as UserRole)}
                className="app-select !bg-white"
              >
                <option value="member">Member (Thành viên)</option>
                <option value="admin">Admin (Quản trị viên)</option>
                {editingUser.role === "super_admin" && (
                  <option value="super_admin">Super Admin</option>
                )}
              </select>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {savingEdit ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-100">
          {loadingUsers ? (
            <LoadingState compact label="Đang tải danh sách tài khoản..." />
          ) : (
            usersList.map((u) => {
              const roleKey: UserRole = u.role || "member";
              const badge = ROLE_BADGE[roleKey] || ROLE_BADGE.member;
              const isSelf = u.uid === user?.uid;
              const canEdit = isSuperAdmin || (user?.role === "admin" && roleKey === "member");
              const canDelete = isSuperAdmin && !isSelf && roleKey !== "super_admin";

              return (
                <div
                  key={u.uid}
                  className="py-3 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-sm shrink-0">
                      {u.displayName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {u.displayName}
                        </p>
                        {isSelf && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">
                            Bạn
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">{u.email}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badge.classes}`}>
                      {badge.label}
                    </span>

                    <ActionMenu
                      onEdit={canEdit ? () => openEdit(u) : undefined}
                      onDelete={canDelete ? () => setConfirmDeleteUser(u) : undefined}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Danh sách gia đình + Nút mở Popup tạo gia đình (Chỉ Super Admin) */}
      {isSuperAdmin && (
        <div className="relative overflow-hidden app-card bg-gradient-to-bl from-amber-50/40 via-white to-purple-50/40 p-3.5 sm:p-6 space-y-3 sm:space-y-4">
          <div className="pointer-events-none absolute -right-10 -bottom-10 w-36 h-36 rounded-full bg-purple-400/15" />
          <div className="pointer-events-none absolute left-10 -top-8 w-24 h-24 rounded-full bg-amber-300/15" />
          <div className="relative z-10 !mt-0 flex items-center justify-between gap-3">
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <i className="fi fi-rr-home text-brand-600" />
              <span>Gia đình ({families.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateFamilyModal(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 active:scale-95 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-all"
            >
              <i className="fi fi-rr-plus text-xs sm:text-sm" />
              <span>Tạo gia đình</span>
            </button>
          </div>

          {editingFamily && (
            <form
              onSubmit={handleSaveFamily}
              className="p-4 rounded-2xl bg-brand-50/60 border border-brand-200 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-brand-900">
                  Sửa gia đình: {editingFamily.name}
                </h4>
                <button
                  type="button"
                  onClick={() => setEditingFamily(null)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Hủy
                </button>
              </div>

              <input
                type="text"
                required
                value={editFamilyName}
                onChange={(e) => setEditFamilyName(e.target.value)}
                placeholder="Tên gia đình"
                className="app-input !bg-white"
              />

              <div className="max-h-44 overflow-y-auto space-y-1.5 p-2 rounded-2xl bg-white border border-slate-200">
                {editableFamilyUsers.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-3">
                    Không có thành viên khả dụng.
                  </p>
                ) : (
                  editableFamilyUsers.map((u) => {
                    const checked = editFamilyMembers.includes(u.uid);
                    return (
                      <label
                        key={u.uid}
                        className={`flex items-center gap-2.5 p-2 rounded-xl cursor-pointer text-xs sm:text-sm ${checked ? "bg-brand-50 text-brand-800 font-semibold" : "hover:bg-slate-50"
                          }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleMemberSelection(u.uid, editFamilyMembers, setEditFamilyMembers)
                          }
                          className="w-4 h-4 rounded accent-brand-600"
                        />
                        <span className="truncate">{u.displayName}</span>
                      </label>
                    );
                  })
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingFamily}
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                >
                  {savingFamily ? "Đang lưu..." : "Lưu gia đình"}
                </button>
              </div>
            </form>
          )}

          {loadingFamilies ? (
            <LoadingState compact label="Đang tải danh sách gia đình..." />
          ) : families.length === 0 ? (
            <p className="text-sm text-slate-400">Chưa có gia đình nào.</p>
          ) : (
            <div className="space-y-3">
              {families.map((fam) => {
                const members = usersList.filter((u) => fam.memberIds?.includes(u.uid));
                return (
                  <div
                    key={fam.id}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm sm:text-base">
                          {fam.name}
                        </h4>
                        <p className="text-xs text-slate-500">
                          {members.length} thành viên
                        </p>
                      </div>
                      <ActionMenu
                        onEdit={() => openEditFamily(fam)}
                        onDelete={() => setConfirmDeleteFamily(fam)}
                        editLabel="Sửa / Thành viên"
                      />
                    </div>

                    {members.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {members.map((m) => (
                          <span
                            key={m.uid}
                            className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-medium text-slate-700"
                          >
                            {m.displayName}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tài khoản tiết kiệm & Tính lãi thực tế theo ngày (dưới cùng mục Cài đặt) */}
      <div className="relative overflow-hidden app-card bg-gradient-to-tr from-emerald-50/45 via-white to-amber-50/40 p-3.5 sm:p-6 space-y-3 sm:space-y-4">
        <div className="pointer-events-none absolute -right-10 -bottom-10 w-36 h-36 rounded-full bg-emerald-400/15" />
        <div className="pointer-events-none absolute left-20 -top-6 w-16 h-16 rounded-2xl rotate-12 border border-amber-200/50" />

        <div className="relative z-10 !mt-0 flex items-center justify-between gap-3">
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <i className="fi fi-rr-coins text-emerald-600" />
            <span>Tiết kiệm ({savingsAccounts.length})</span>
          </h3>
          <button
            type="button"
            onClick={openCreateSavingsModal}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-sm transition-all shrink-0"
          >
            <i className="fi fi-rr-plus-small text-base" />
            <span>Tạo tài khoản</span>
          </button>
        </div>

        {savingsAccounts.length > 0 && (
          <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="relative overflow-hidden p-3.5 rounded-2xl bg-gradient-to-br from-slate-100 via-slate-50 to-sky-100/80 shadow-xs">
              <div className="pointer-events-none absolute -right-4 -top-4 w-14 h-14 rounded-full bg-sky-400/20" />
              <div className="pointer-events-none absolute -left-3 -bottom-4 w-10 h-10 rounded-xl rotate-12 bg-slate-400/15" />
              <p className="relative z-10 text-[11px] font-semibold text-slate-600">Tổng tiền gốc</p>
              <div className="relative z-10 flex items-center justify-between gap-1.5 mt-1">
                <MaskedAmount
                  value={formatVND(savingsSummary.principal)}
                  visible={Boolean(visibleSavingsFields["summary-principal"])}
                  className="text-sm sm:text-base font-bold text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => toggleSavingsField("summary-principal")}
                  title={visibleSavingsFields["summary-principal"] ? "Ẩn" : "Xem"}
                  aria-label="Ẩn hoặc hiện tổng tiền gốc"
                  className="w-6 h-6 rounded-lg bg-white/70 hover:bg-white text-slate-600 flex items-center justify-center shrink-0 transition-colors"
                >
                  <i
                    className={`fi ${visibleSavingsFields["summary-principal"] ? "fi-rr-eye-crossed" : "fi-rr-eye"
                      } text-xs`}
                  />
                </button>
              </div>
            </div>

            <div className="relative overflow-hidden p-3.5 rounded-2xl bg-gradient-to-br from-amber-100/90 via-amber-50 to-orange-100/80 shadow-xs">
              <div className="pointer-events-none absolute -right-4 -bottom-4 w-16 h-16 rounded-full bg-amber-400/20" />
              <div className="pointer-events-none absolute right-6 -top-3 w-8 h-8 rounded-xl rotate-45 bg-orange-400/15" />
              <p className="relative z-10 text-[11px] font-semibold text-amber-800">Lãi hôm nay (/ngày)</p>
              <p className="relative z-10 text-sm sm:text-base font-extrabold text-amber-900 mt-1">
                +{formatVND(savingsSummary.dailyInterest)}
              </p>
            </div>

            <div className="relative overflow-hidden p-3.5 rounded-2xl bg-gradient-to-br from-emerald-100/90 via-emerald-50 to-teal-100/80 shadow-xs">
              <div className="pointer-events-none absolute -right-5 -top-5 w-16 h-16 rounded-full bg-emerald-400/20" />
              <div className="pointer-events-none absolute left-1/2 -bottom-4 w-10 h-10 rounded-2xl rotate-12 bg-teal-400/15" />
              <p className="relative z-10 text-[11px] font-semibold text-emerald-800">Lãi thực tế đến nay</p>
              <div className="relative z-10 flex items-center justify-between gap-1.5 mt-1">
                <MaskedAmount
                  value={`+${formatVND(savingsSummary.interest)}`}
                  visible={Boolean(visibleSavingsFields["summary-interest"])}
                  className="text-sm sm:text-base font-extrabold text-emerald-800"
                />
                <button
                  type="button"
                  onClick={() => toggleSavingsField("summary-interest")}
                  title={visibleSavingsFields["summary-interest"] ? "Ẩn" : "Xem"}
                  aria-label="Ẩn hoặc hiện lãi thực tế đến nay"
                  className="w-6 h-6 rounded-lg bg-white/70 hover:bg-white text-emerald-700 flex items-center justify-center shrink-0 transition-colors"
                >
                  <i
                    className={`fi ${visibleSavingsFields["summary-interest"] ? "fi-rr-eye-crossed" : "fi-rr-eye"
                      } text-xs`}
                  />
                </button>
              </div>
            </div>

            <div className="relative overflow-hidden p-3.5 rounded-2xl bg-gradient-to-br from-brand-100/90 via-sky-50 to-indigo-100/85 shadow-xs">
              <div className="pointer-events-none absolute -right-4 -bottom-4 w-16 h-16 rounded-full bg-indigo-400/20" />
              <div className="pointer-events-none absolute left-4 -top-4 w-10 h-10 rounded-2xl rotate-12 bg-brand-400/15" />
              <p className="relative z-10 text-[11px] font-semibold text-brand-800">Tổng gốc + lãi</p>
              <div className="relative z-10 flex items-center justify-between gap-1.5 mt-1">
                <MaskedAmount
                  value={formatVND(savingsSummary.total)}
                  visible={Boolean(visibleSavingsFields["summary-total"])}
                  className="text-sm sm:text-base font-extrabold text-brand-800"
                />
                <button
                  type="button"
                  onClick={() => toggleSavingsField("summary-total")}
                  title={visibleSavingsFields["summary-total"] ? "Ẩn" : "Xem"}
                  aria-label="Ẩn hoặc hiện tổng gốc và lãi"
                  className="w-6 h-6 rounded-lg bg-white/70 hover:bg-white text-brand-700 flex items-center justify-center shrink-0 transition-colors"
                >
                  <i
                    className={`fi ${visibleSavingsFields["summary-total"] ? "fi-rr-eye-crossed" : "fi-rr-eye"
                      } text-xs`}
                  />
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="relative z-10 space-y-2">
          {loadingSavings ? (
            <LoadingState compact label="Đang tải tài khoản tiết kiệm..." />
          ) : savingsAccounts.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">
              Chưa có tài khoản tiết kiệm nào.
            </p>
          ) : (
            savingsAccounts.map((acc) => {
              const calc = calculateSavingsInterest(acc.principal, acc.annualRate, acc.startDate);
              const isExpanded = Boolean(expandedSavingsIds[acc.id]);
              return (
                <div
                  key={acc.id}
                  className={`rounded-2xl border transition-all overflow-hidden ${isExpanded
                    ? "bg-white border-emerald-200/90 shadow-xs"
                    : "bg-white/85 border-slate-200/80 hover:border-slate-300"
                    }`}
                >
                  <div
                    onClick={() => toggleSavingsExpand(acc.id)}
                    className={`cursor-pointer flex items-center justify-between gap-2 px-3.5 py-2.5 transition-colors ${isExpanded ? "bg-emerald-50/35" : "hover:bg-slate-50/70"
                      }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <i
                        className={`fi fi-rr-angle-small-down text-base text-slate-400 transition-transform duration-200 shrink-0 ${isExpanded ? "rotate-180 text-emerald-600" : ""
                          }`}
                      />
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {acc.name || "Tài khoản tiết kiệm"}
                      </p>
                      {acc.familyId && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100/80 text-emerald-800 shrink-0">
                          {families.find((f) => f.id === acc.familyId)?.name || "Gia đình"}
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ActionMenu
                        onEdit={() => openEditSavingsModal(acc)}
                        onDelete={() => setConfirmDeleteSavings(acc)}
                      />
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-3.5 pb-3 pt-2.5 border-t border-emerald-100/80 bg-emerald-50/15 grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-2 text-xs">
                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-500 block">Số tiền gốc</span>
                        <div className="flex items-center gap-1">
                          <MaskedAmount
                            value={formatVND(acc.principal)}
                            visible={Boolean(visibleSavingsFields[`${acc.id}-principal`])}
                            className="font-bold text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => toggleSavingsField(`${acc.id}-principal`)}
                            title={visibleSavingsFields[`${acc.id}-principal`] ? "Ẩn" : "Xem"}
                            aria-label="Ẩn hoặc hiện số tiền gốc"
                            className="w-5 h-5 rounded-md hover:bg-slate-200/70 text-slate-500 flex items-center justify-center shrink-0 transition-colors"
                          >
                            <i
                              className={`fi ${visibleSavingsFields[`${acc.id}-principal`]
                                ? "fi-rr-eye-crossed"
                                : "fi-rr-eye"
                                } text-[11px]`}
                            />
                          </button>
                        </div>
                      </div>

                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-500 block">Gửi từ ngày</span>
                        <span className="font-semibold text-slate-800">
                          {acc.startDate.split("-").reverse().join("/")}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-500 block">Đã cộng lãi</span>
                        <span className="font-bold text-emerald-700">{calc.days} ngày</span>
                      </div>

                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-500 block">Lãi hôm nay</span>
                        <span className="font-bold text-amber-700">
                          +{formatVND(calc.dailyInterest)}/ngày
                        </span>
                      </div>

                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-500 block">Tổng lãi</span>
                        <span className="font-bold text-emerald-600">
                          +{formatVND(calc.interest)}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-500 block">Tổng gốc + lãi</span>
                        <div className="flex items-center gap-1">
                          <MaskedAmount
                            value={formatVND(calc.total)}
                            visible={Boolean(visibleSavingsFields[`${acc.id}-total`])}
                            className="font-extrabold text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => toggleSavingsField(`${acc.id}-total`)}
                            title={visibleSavingsFields[`${acc.id}-total`] ? "Ẩn" : "Xem"}
                            aria-label="Ẩn hoặc hiện tổng gốc và lãi"
                            className="w-5 h-5 rounded-md hover:bg-slate-200/70 text-slate-500 flex items-center justify-center shrink-0 transition-colors"
                          >
                            <i
                              className={`fi ${visibleSavingsFields[`${acc.id}-total`]
                                ? "fi-rr-eye-crossed"
                                : "fi-rr-eye"
                                } text-[11px]`}
                            />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Popup Tạo tài khoản */}
      <Modal
        open={showCreateUserModal}
        onClose={() => setShowCreateUserModal(false)}
        size="md"
        mobileSheet
        zIndex={90}
        title="Tạo tài khoản mới"
        icon="fi-rr-user-add"
        iconClassName="text-brand-600"
      >

        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Họ và tên</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nguyễn Văn A"
              className="app-input"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Email</label>
            <input
              type="text"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="..."
              className="app-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Mật khẩu (≥ 6 ký tự)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              className="app-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Phân quyền</label>
            <select
              value={newRole}
              disabled={!isSuperAdmin}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="app-select"
            >
              <option value="member">Member</option>
              {isSuperAdmin && <option value="admin">Admin</option>}
            </select>
          </div>

          <button type="submit" disabled={creating} className="app-btn-primary">
            {creating ? "Đang tạo..." : "Tạo tài khoản"}
          </button>
        </form>
      </Modal>

      {/* Popup Tạo gia đình */}
      <Modal
        open={showCreateFamilyModal && isSuperAdmin}
        onClose={() => setShowCreateFamilyModal(false)}
        size="md"
        mobileSheet
        zIndex={90}
        title="Tạo gia đình mới"
        icon="fi-rr-home"
        iconClassName="text-brand-600"
      >

        <form onSubmit={handleCreateFamily} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Tên gia đình
            </label>
            <input
              type="text"
              required
              value={familyName}
              onChange={(e) => setFamilyName(e.target.value)}
              placeholder="VD: Gia đình Minh Đức"
              className="app-input"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Chọn thành viên ({selectedFamilyMembers.length})
            </label>
            <div className="max-h-52 overflow-y-auto space-y-1.5 p-2 rounded-2xl bg-slate-50 border border-slate-200">
              {usersWithoutFamily.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">
                  Không còn thành viên nào chưa có gia đình.
                </p>
              ) : (
                usersWithoutFamily.map((u) => {
                  const checked = selectedFamilyMembers.includes(u.uid);
                  return (
                    <label
                      key={u.uid}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl cursor-pointer text-xs sm:text-sm ${checked ? "bg-brand-50 text-brand-800 font-semibold" : "hover:bg-white"
                        }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          toggleMemberSelection(u.uid, selectedFamilyMembers, setSelectedFamilyMembers)
                        }
                        className="w-4 h-4 rounded accent-brand-600"
                      />
                      <span className="truncate">{u.displayName}</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <button type="submit" disabled={creatingFamily} className="app-btn-primary">
            {creatingFamily ? "Đang tạo..." : "Tạo gia đình"}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteUser)}
        title="Xác nhận xóa tài khoản"
        message={
          confirmDeleteUser
            ? `Bạn có chắc muốn xóa tài khoản "${confirmDeleteUser.displayName}" (${confirmDeleteUser.email})?`
            : ""
        }
        onCancel={() => setConfirmDeleteUser(null)}
        onConfirm={handleConfirmDeleteUser}
      />

      <ConfirmModal
        open={Boolean(confirmDeleteFamily)}
        title="Xác nhận xóa gia đình"
        message={
          confirmDeleteFamily
            ? `Bạn có chắc muốn xóa gia đình "${confirmDeleteFamily.name}"? Các thành viên sẽ không còn liên kết với gia đình này.`
            : ""
        }
        onCancel={() => setConfirmDeleteFamily(null)}
        onConfirm={handleConfirmDeleteFamily}
      />

      {/* Popup Tạo / Sửa Tài khoản tiết kiệm */}
      <Modal
        open={showSavingsModal}
        onClose={() => setShowSavingsModal(false)}
        size="md"
        mobileSheet
        zIndex={90}
        title={editingSavings ? "Sửa tài khoản tiết kiệm" : "Tạo tài khoản tiết kiệm"}
        icon="fi-rr-coins"
        iconClassName="text-emerald-600"
      >

        <form onSubmit={handleSaveSavings} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Tên tài khoản (tùy chọn)
            </label>
            <input
              type="text"
              value={savingsName}
              onChange={(e) => setSavingsName(e.target.value)}
              placeholder="VD: Sổ tiết kiệm kỳ hạn 12 tháng"
              className="app-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Gia đình gắn với tài khoản
            </label>
            <select
              value={savingsFamilyId}
              onChange={(e) => setSavingsFamilyId(e.target.value)}
              className="app-input"
            >
              <option value="">Không gắn gia đình (Cá nhân)</option>
              {families.map((fam) => (
                <option key={fam.id} value={fam.id}>
                  {fam.name}
                </option>
              ))}
              {user?.familyId && !families.some((f) => f.id === user.familyId) && (
                <option value={user.familyId}>Gia đình hiện tại</option>
              )}
              {editingSavings?.familyId &&
                editingSavings.familyId !== user?.familyId &&
                !families.some((f) => f.id === editingSavings.familyId) && (
                  <option value={editingSavings.familyId}>Gia đình đã gắn</option>
                )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Số tiền gốc (VNĐ)
            </label>
            <input
              type="text"
              inputMode="numeric"
              required
              value={savingsPrincipal}
              onChange={handleSavingsPrincipalChange}
              placeholder="VD: 50.000.000"
              className="app-input text-base font-bold"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Lãi suất (%/năm)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={savingsRate}
                onChange={(e) => setSavingsRate(e.target.value)}
                placeholder="VD: 5.5"
                className="app-input"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Ngày bắt đầu gửi
              </label>
              <DateInput
                required
                value={savingsStartDate}
                onChange={setSavingsStartDate}
                aria-label="Ngày bắt đầu gửi"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <i className="fi fi-rr-bell-ring text-sm" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">
                  Thông báo lãi hàng ngày (PWA)
                </p>
                <p className="text-[11px] text-slate-500">
                  Bắn thông báo cộng lãi &amp; tổng lãi theo giờ hẹn
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                role="switch"
                aria-checked={savingsNotifyEnabled}
                onClick={() => setSavingsNotifyEnabled((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  savingsNotifyEnabled ? "bg-emerald-600" : "bg-slate-300"
                }`}
                title={savingsNotifyEnabled ? "Đang bật báo lãi" : "Đang tắt báo lãi"}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    savingsNotifyEnabled ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
              <input
                type="time"
                value={savingsNotifyTime}
                onChange={(e) => setSavingsNotifyTime(e.target.value)}
                disabled={!savingsNotifyEnabled}
                className="h-9 px-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {Number(savingsPrincipal.replace(/\D/g, "")) > 0 && savingsStartDate && (
            <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Số ngày đã cộng lãi đến hôm nay</span>
                <span className="font-bold text-slate-900">{previewSavingsCalc.days} ngày</span>
              </div>
              <div className="flex items-center justify-between text-xs text-amber-700">
                <span>Lãi cộng hôm nay (/ngày)</span>
                <span className="font-bold">+{formatVND(previewSavingsCalc.dailyInterest)}/ngày</span>
              </div>
              <div className="flex items-center justify-between text-xs text-emerald-700">
                <span>Tiền lãi thực tế</span>
                <span className="font-bold">+{formatVND(previewSavingsCalc.interest)}</span>
              </div>
              <div className="flex items-center justify-between text-sm font-extrabold text-slate-900 pt-1 border-t border-emerald-200/60">
                <span>Tổng gốc + lãi</span>
                <span>{formatVND(previewSavingsCalc.total)}</span>
              </div>
            </div>
          )}

          <button type="submit" disabled={savingSavings} className="app-btn-primary">
            {savingSavings
              ? "Đang lưu..."
              : editingSavings
                ? "Cập nhật tài khoản"
                : "Tạo tài khoản tiết kiệm"}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteSavings)}
        title="Xác nhận xóa tài khoản tiết kiệm"
        message={
          confirmDeleteSavings
            ? `Bạn có chắc muốn xóa "${confirmDeleteSavings.name || "Tài khoản tiết kiệm"}" (${formatVND(confirmDeleteSavings.principal)})?`
            : ""
        }
        onCancel={() => setConfirmDeleteSavings(null)}
        onConfirm={handleConfirmDeleteSavings}
      />
    </div>
  );
}
