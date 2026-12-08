"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { isFirebaseConfigured } from "@/lib/firebase";

export default function AuthScreen() {
  const { signInWithGoogle, signInWithEmail, registerWithEmail, enterDemoMode } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (isRegister) {
        await registerWithEmail(email, password, name || "Thành viên");
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Đăng nhập thất bại. Vui lòng thử lại.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-50 via-slate-50 to-indigo-50 p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-soft border border-slate-200/70 p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-brand-600 text-white flex items-center justify-center shadow-md mb-3">
            <i className="fi fi-sr-sparkles text-2xl" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Chào mừng đến iSimple</h1>
          <p className="text-sm text-slate-500 mt-1">
            Quản lý Lịch Âm Dương, Thu Chi hàng ngày & Thông báo
          </p>
        </div>

        {!isFirebaseConfigured && (
          <div className="mb-5 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs leading-relaxed">
            <div className="font-semibold flex items-center gap-1.5 mb-1">
              <i className="fi fi-rr-info text-sm" />
              <span>Chưa cấu hình biến môi trường Firebase</span>
            </div>
            Bạn có thể nhấn <strong>Dùng thử ngay (Chế độ Demo)</strong> để trải nghiệm đầy đủ giao diện và dữ liệu lưu trên trình duyệt.
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-lunar-50 border border-lunar-100 text-lunar-700 text-xs flex items-center gap-2">
            <i className="fi fi-rr-exclamation text-sm shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isFirebaseConfigured && (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {isRegister && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mật khẩu</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm transition-colors disabled:opacity-60"
            >
              {submitting ? "Đang xử lý..." : isRegister ? "Tạo tài khoản" : "Đăng nhập"}
            </button>

            <div className="relative my-4 flex items-center justify-center">
              <div className="border-t border-slate-200 w-full" />
              <span className="bg-white px-3 text-xs text-slate-400">hoặc</span>
              <div className="border-t border-slate-200 w-full" />
            </div>

            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <i className="fi fi-rr-globe text-base text-brand-600" />
              <span>Tiếp tục với Google</span>
            </button>

            <p className="text-center text-xs text-slate-500 pt-1">
              {isRegister ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
              <button
                type="button"
                onClick={() => setIsRegister((prev) => !prev)}
                className="text-brand-600 font-semibold hover:underline"
              >
                {isRegister ? "Đăng nhập" : "Đăng ký ngay"}
              </button>
            </p>
          </form>
        )}

        <div className="mt-4 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => enterDemoMode("Người dùng Demo")}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <i className="fi fi-rr-play text-sm" />
            <span>Dùng thử ngay (Chế độ Demo)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
