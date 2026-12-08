"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { isFirebaseConfigured } from "@/lib/firebase";
import { UserProfile, UserRole } from "@/types";

interface SettingsViewProps {
  usersList: UserProfile[];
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
}

const ROLE_BADGE: Record<UserRole, { label: string; classes: string }> = {
  super_admin: { label: "Super Admin", classes: "bg-purple-100 text-purple-700" },
  admin: { label: "Admin", classes: "bg-brand-100 text-brand-700" },
  member: { label: "Member", classes: "bg-slate-100 text-slate-600" },
};

export default function SettingsView({
  usersList,
  pushStatus,
  onEnablePush,
  onDisablePush,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
}: SettingsViewProps) {
  const { user, isDemoMode } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";
  const isAdminOrSuper = user?.role === "admin" || isSuperAdmin;

  // Form tạo user mới
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("member");
  const [creating, setCreating] = useState(false);

  // Modal / Inline sửa user
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editRole, setEditRole] = useState<UserRole>("member");
  const [savingEdit, setSavingEdit] = useState(false);

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setCreating(true);
    try {
      const res = await onCreateUser({
        displayName: newName,
        email: newEmail,
        password: newPassword,
        role: isSuperAdmin ? newRole : "member",
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setNewName("");
        setNewEmail("");
        setNewPassword("");
        setNewRole("member");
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
    setFeedback(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingEdit(true);
    setFeedback(null);
    try {
      const res = await onUpdateUser({
        uid: editingUser.uid,
        displayName: editName,
        email: editEmail,
        password: editPassword.trim() ? editPassword : undefined,
        role: editRole,
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setEditingUser(null);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (target: UserProfile) => {
    setFeedback(null);
    const res = await onDeleteUser(target.uid);
    setFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
            feedback.ok
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <span className="flex items-center gap-2">
            <i className={`fi ${feedback.ok ? "fi-sr-check-circle" : "fi-rr-exclamation"}`} />
            {feedback.text}
          </span>
          <button onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <i className="fi fi-rr-cross-small text-lg" />
          </button>
        </div>
      )}

      {/* Trạng thái hệ thống */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-soft flex items-center justify-between">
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

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-soft flex items-center justify-between">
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

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-soft flex items-center justify-between">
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Form Tạo User mới */}
        <form
          onSubmit={handleCreate}
          className="app-card p-5 space-y-4 h-fit"
        >
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <i className="fi fi-rr-user-add text-brand-600" />
            <span>Tạo tài khoản</span>
          </h3>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Họ và tên</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nguyễn Văn A"
              className="app-input"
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

          <button
            type="submit"
            disabled={creating}
            className="app-btn-primary"
          >
            {creating ? "Đang tạo..." : "Tạo tài khoản"}
          </button>
        </form>

        {/* Danh sách User + Sửa / Phân quyền */}
        <div className="lg:col-span-2 app-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <i className="fi fi-rr-users-alt text-brand-600" />
              <span>Danh sách tài khoản ({usersList.length})</span>
            </h3>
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
            {usersList.map((u) => {
              const roleKey: UserRole = u.role || "member";
              const badge = ROLE_BADGE[roleKey] || ROLE_BADGE.member;
              const isSelf = u.uid === user?.uid;
              const canEdit = isSuperAdmin || (user?.role === "admin" && roleKey === "member");
              const canDelete = isSuperAdmin && !isSelf && roleKey !== "super_admin";

              return (
                <div
                  key={u.uid}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-sm shrink-0">
                      {u.displayName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {u.displayName}
                        </p>
                        {isSelf && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                            Bạn
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">{u.email}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badge.classes}`}>
                      {badge.label}
                    </span>

                    {canEdit && (
                      <button
                        onClick={() => openEdit(u)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1"
                      >
                        <i className="fi fi-rr-edit text-xs" />
                        <span>Sửa</span>
                      </button>
                    )}

                    {canDelete && (
                      <button
                        onClick={() => handleDelete(u)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-lunar-600 hover:bg-lunar-50"
                        title="Xóa tài khoản"
                      >
                        <i className="fi fi-rr-trash text-sm" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
