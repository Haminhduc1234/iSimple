"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { isFirebaseConfigured } from "@/lib/firebase";
import AppLogo from "@/components/AppLogo";

export default function AuthScreen() {
  const { signInWithEmail, registerWithEmail } = useAuth();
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
    <div className="min-h-[100dvh] flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md app-card p-6 sm:p-8 my-auto">
        <div className="flex flex-col items-center text-center mb-6">
          <AppLogo size="lg" />
          <h1 className="text-2xl font-bold text-slate-900 mt-3">iSimple</h1>
          <p className="text-sm text-slate-500 mt-1">Gia đình · Lịch Âm Dương · Thu Chi</p>
        </div>

        {!isFirebaseConfigured && (
          <div className="mb-4 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs leading-relaxed">
            Chưa cấu hình biến môi trường Firebase trong <code className="font-semibold">.env.local</code>.
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-lunar-50 border border-lunar-100 text-lunar-700 text-xs flex items-center gap-2">
            <i className="fi fi-rr-exclamation text-sm shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isFirebaseConfigured && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Họ và tên</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="app-input"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@example.com"
                className="app-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mật khẩu</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="app-input"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="app-btn-primary"
            >
              {submitting ? "Đang xử lý..." : isRegister ? "Tạo tài khoản" : "Đăng nhập"}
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
      </div>
    </div>
  );
}
