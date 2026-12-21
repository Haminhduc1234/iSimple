"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { isFirebaseConfigured } from "@/lib/firebase";
import AppLogo from "@/components/AppLogo";

export default function AuthScreen() {
  const { signInWithEmail } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const trimmed = email.trim();
      const fullEmail = trimmed.includes("@") ? trimmed : `${trimmed}@gmail.com`;
      await signInWithEmail(fullEmail, password);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Đăng nhập thất bại. Vui lòng thử lại.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative overflow-hidden min-h-[100dvh] flex items-center justify-center bg-gradient-to-br from-sky-50 via-slate-100 to-indigo-50/80 p-4">
      {/* Các chi tiết hình học cách điệu ở nền màn hình đăng nhập */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgb(148 163 184 / 0.35) 1px, transparent 0)",
          backgroundSize: "24px 24px",
        }}
      />
      <div className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-brand-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 -right-24 w-96 h-96 rounded-full bg-indigo-400/20 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full border border-brand-200/35" />
      <div className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 w-[680px] h-[680px] rounded-full border border-dashed border-indigo-200/35" />
      <div className="pointer-events-none absolute top-1/4 -right-12 w-44 h-44 rounded-full bg-emerald-400/15" />
      <div className="pointer-events-none absolute bottom-1/4 -left-10 w-36 h-36 rounded-full bg-amber-400/15" />
      <div className="pointer-events-none absolute -top-10 right-1/4 w-28 h-28 rounded-full bg-rose-400/12" />
      <div className="pointer-events-none absolute -bottom-8 left-1/4 w-28 h-28 rounded-full bg-sky-400/15" />
      <div className="pointer-events-none absolute top-16 left-8 sm:left-24 w-24 h-24 rounded-full border-2 border-brand-300/40" />
      <div className="pointer-events-none absolute top-22 left-14 sm:left-30 w-12 h-12 rounded-full border border-sky-300/45" />
      <div className="pointer-events-none absolute bottom-20 right-8 sm:right-24 w-24 h-24 rounded-full border-2 border-indigo-300/40" />
      <div className="pointer-events-none absolute top-28 right-8 sm:right-32 w-12 h-12 rounded-2xl rotate-12 bg-brand-200/30 border border-brand-300/35" />
      <div className="pointer-events-none absolute bottom-28 left-8 sm:left-28 w-11 h-11 rounded-xl -rotate-12 bg-amber-200/30 border border-amber-300/35" />
      <div className="pointer-events-none absolute top-2/3 right-10 sm:right-36 w-8 h-8 rounded-lg rotate-45 bg-emerald-200/30 border border-emerald-300/40" />
      <div className="pointer-events-none absolute top-1/2 left-12 sm:left-20 w-3.5 h-3.5 rounded-full bg-emerald-400/50" />
      <div className="pointer-events-none absolute top-20 left-1/2 w-2.5 h-2.5 rounded-full bg-amber-400/60" />
      <div className="pointer-events-none absolute bottom-16 left-1/3 w-3 h-3 rounded-full bg-rose-400/45" />

      {/* Các icon huy hiệu nổi mờ phía sau trên màn hình lớn */}
      <div className="pointer-events-none hidden md:flex absolute top-24 left-[14%] -rotate-6 items-center gap-2 px-3 py-2 rounded-2xl bg-white/65 backdrop-blur-md border border-white/80 shadow-sm text-xs font-semibold text-brand-700">
        <span className="w-6 h-6 rounded-lg bg-brand-100 text-brand-600 flex items-center justify-center">
          <i className="fi fi-rr-calendar text-xs" />
        </span>
        <span>Lịch Âm Dương</span>
      </div>
      <div className="pointer-events-none hidden md:flex absolute bottom-28 left-[16%] rotate-6 items-center gap-2 px-3 py-2 rounded-2xl bg-white/65 backdrop-blur-md border border-white/80 shadow-sm text-xs font-semibold text-emerald-700">
        <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
          <i className="fi fi-rr-wallet text-xs" />
        </span>
        <span>Thu Chi</span>
      </div>
      <div className="pointer-events-none hidden md:flex absolute top-32 right-[13%] rotate-6 items-center gap-2 px-3 py-2 rounded-2xl bg-white/65 backdrop-blur-md border border-white/80 shadow-sm text-xs font-semibold text-amber-700">
        <span className="w-6 h-6 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
          <i className="fi fi-rr-sack-dollar text-xs" />
        </span>
        <span>Quỹ gia đình</span>
      </div>
      <div className="pointer-events-none hidden md:flex absolute bottom-24 right-[15%] -rotate-6 items-center gap-2 px-3 py-2 rounded-2xl bg-white/65 backdrop-blur-md border border-white/80 shadow-sm text-xs font-semibold text-indigo-700">
        <span className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
          <i className="fi fi-rr-bell text-xs" />
        </span>
        <span>Thông báo</span>
      </div>

      <div className="relative z-10 overflow-hidden w-full max-w-md app-card bg-gradient-to-br from-white via-white to-sky-50/55 p-6 sm:p-8 my-auto shadow-xl border border-white/90">
        {/* Các chi tiết cách điệu nhẹ bên trong card đăng nhập */}
        <div className="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full bg-brand-400/14" />
        <div className="pointer-events-none absolute -right-4 -top-4 w-20 h-20 rounded-full border border-brand-300/35" />
        <div className="pointer-events-none absolute -left-8 -bottom-10 w-32 h-32 rounded-full bg-indigo-400/14" />
        <div className="pointer-events-none absolute right-6 bottom-6 w-10 h-10 rounded-2xl rotate-12 border border-emerald-300/45 bg-emerald-100/30" />
        <div className="pointer-events-none absolute left-6 top-8 w-6 h-6 rounded-lg -rotate-12 border border-sky-300/45 bg-sky-100/30" />
        <div className="pointer-events-none absolute left-14 top-6 w-2.5 h-2.5 rounded-full bg-amber-300/70" />
        <div className="pointer-events-none absolute right-14 bottom-14 w-2 h-2 rounded-full bg-rose-300/65" />

        <div className="relative z-10 flex flex-col items-center text-center mb-6">
          <AppLogo size="lg" />
          <h1 className="text-2xl font-bold text-slate-900 mt-3">iSimple</h1>
          <p className="text-sm text-slate-500 mt-1">Gia đình · Lịch Âm Dương · Thu Chi</p>
        </div>

        {!isFirebaseConfigured && (
          <div className="relative z-10 mb-4 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs leading-relaxed">
            Chưa cấu hình biến môi trường Firebase trong <code className="font-semibold">.env.local</code>.
          </div>
        )}

        {error && (
          <div className="relative z-10 mb-4 p-3 rounded-xl bg-lunar-50 border border-lunar-100 text-lunar-700 text-xs flex items-center gap-2">
            <i className="fi fi-rr-exclamation text-sm shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isFirebaseConfigured && (
          <form onSubmit={handleSubmit} className="relative z-10 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Email</label>
              <input
                type="text"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="..."
                className="app-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mật khẩu</label>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value.replace(/\D/g, ""))}
                placeholder="••••••••"
                className="app-input"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="app-btn-primary"
            >
              {submitting ? "Đang xử lý..." : "Đăng nhập"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
