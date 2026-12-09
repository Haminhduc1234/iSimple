"use client";

import React, { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { isFirebaseConfigured } from "@/lib/firebase";
import { Family, UserProfile, UserRole } from "@/types";
import ActionMenu from "@/components/ActionMenu";
import ConfirmModal from "@/components/ConfirmModal";
import LoadingState from "@/components/LoadingState";

interface SettingsViewProps {
  usersList: UserProfile[];
  families: Family[];
  loadingUsers?: boolean;
  loadingFamilies?: boolean;
  pushStatus: "idle" | "enabled" | "denied" | "unsupported";
  onEnablePush: () => Promise<{ ok: boolean; message: string }>;
  onDisablePush: () => Promise<{ ok: boolean; message: string }>;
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
  loadingUsers = false,
  loadingFamilies = false,
  pushStatus,
  onEnablePush,
  onDisablePush,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onCreateFamily,
  onUpdateFamily,
  onDeleteFamily,
  onNotify,
}: SettingsViewProps) {
  const { user, isDemoMode } = useAuth();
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

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowCreateUserModal(false);
        setShowCreateFamilyModal(false);
      }
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, []);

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
      const res = await onCreateUser({
        displayName: newName,
        email: newEmail,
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

  return (
    <div className="space-y-5">
      {/* Trạng thái hệ thống */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="relative overflow-hidden rounded-3xl p-4 border border-emerald-200/80 bg-gradient-to-br from-white via-white to-emerald-50/70 shadow-soft flex items-center justify-between">
          <div className="pointer-events-none absolute -left-6 -top-6 w-20 h-20 rounded-full bg-emerald-400/15" />
          <div>
            <p className="text-xs text-slate-500">Chế độ chạy</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">
              {isFirebaseConfigured && !isDemoMode ? "Firebase Production" : "Demo Local"}
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
              isFirebaseConfigured && !isDemoMode
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {isFirebaseConfigured && !isDemoMode ? "Online" : "Demo"}
          </span>
        </div>

        <div className="relative overflow-hidden rounded-3xl p-4 border border-purple-200/80 bg-gradient-to-tr from-purple-50/70 via-white to-pink-50/50 shadow-soft flex items-center justify-between">
          <div className="pointer-events-none absolute left-1/2 -bottom-6 w-16 h-16 rounded-2xl rotate-12 bg-purple-400/15" />
          <div>
            <p className="text-xs text-slate-500">Quyền hiện tại của bạn</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">{user?.email}</p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
              ROLE_BADGE[user?.role || "member"].classes
            }`}
          >
            {ROLE_BADGE[user?.role || "member"].label}
          </span>
        </div>

        <div className="relative overflow-hidden rounded-3xl p-4 border border-sky-200/80 bg-gradient-to-bl from-sky-50/70 via-white to-brand-50/70 shadow-soft flex items-center justify-between">
          <div className="pointer-events-none absolute -right-5 -top-5 w-20 h-20 rounded-full border-2 border-sky-300/35" />
          <div>
            <p className="text-xs text-slate-500">Nhận thông báo (Push)</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">
              {pushStatus === "enabled" ? "Đang bật" : "Đang tắt"}
            </p>
          </div>
          {pushStatus !== "unsupported" && (
            <button
              type="button"
              onClick={() => (pushStatus === "enabled" ? onDisablePush() : onEnablePush())}
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                pushStatus === "enabled" ? "bg-emerald-500" : "bg-slate-300"
              }`}
              aria-label="Bật hoặc tắt nhận thông báo"
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  pushStatus === "enabled" ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {/* Danh sách tài khoản + Nút mở Popup tạo tài khoản */}
      <div className="relative overflow-hidden app-card bg-gradient-to-tr from-sky-50/40 via-white to-brand-50/40 p-5 sm:p-6 space-y-4">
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
        <div className="relative overflow-hidden app-card bg-gradient-to-bl from-amber-50/40 via-white to-purple-50/40 p-5 sm:p-6 space-y-4">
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
                {usersList.map((u) => {
                  const checked = editFamilyMembers.includes(u.uid);
                  return (
                    <label
                      key={u.uid}
                      className={`flex items-center gap-2.5 p-2 rounded-xl cursor-pointer text-xs sm:text-sm ${
                        checked ? "bg-brand-50 text-brand-800 font-semibold" : "hover:bg-slate-50"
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
                })}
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

      {/* Popup Tạo tài khoản */}
      {showCreateUserModal && (
        <div
          onClick={() => setShowCreateUserModal(false)}
          className="fixed inset-0 !mt-0 z-[90] bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <i className="fi fi-rr-user-add text-brand-600" />
                <span>Tạo tài khoản mới</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateUserModal(false)}
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
                aria-label="Đóng"
              >
                <i className="fi fi-rr-cross-small text-xl" />
              </button>
            </div>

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
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="nhanvien@example.com"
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
          </div>
        </div>
      )}

      {/* Popup Tạo gia đình */}
      {showCreateFamilyModal && isSuperAdmin && (
        <div
          onClick={() => setShowCreateFamilyModal(false)}
          className="fixed inset-0 !mt-0 z-[90] bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <i className="fi fi-rr-home text-brand-600" />
                <span>Tạo gia đình mới</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateFamilyModal(false)}
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
                aria-label="Đóng"
              >
                <i className="fi fi-rr-cross-small text-xl" />
              </button>
            </div>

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
                  {usersList.map((u) => {
                    const checked = selectedFamilyMembers.includes(u.uid);
                    return (
                      <label
                        key={u.uid}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl cursor-pointer text-xs sm:text-sm ${
                          checked ? "bg-brand-50 text-brand-800 font-semibold" : "hover:bg-white"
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
                        {u.familyName && (
                          <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 shrink-0">
                            {u.familyName}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              <button type="submit" disabled={creatingFamily} className="app-btn-primary">
                {creatingFamily ? "Đang tạo..." : "Tạo gia đình"}
              </button>
            </form>
          </div>
        </div>
      )}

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
    </div>
  );
}
