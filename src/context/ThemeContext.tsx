"use client";

import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from "react";
import { AppTheme } from "@/types";
import { useAuth } from "@/context/AuthContext";

const THEME_CACHE_KEY = "isimple_app_theme";
const THEME_ACK_KEY = "isimple_ack_theme";
const VALID_THEMES: AppTheme[] = ["default", "christmas", "tet"];

const THEME_META_COLORS: Record<AppTheme, string> = {
  default: "#2563eb",
  christmas: "#15803d",
  tet: "#d22630",
};

interface ThemeContextType {
  theme: AppTheme;
  updatingTheme: boolean;
  hasThemeUpdate: boolean;
  setAppTheme: (nextTheme: AppTheme) => Promise<{ ok: boolean; message: string }>;
  applyThemeUpdate: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "default",
  updatingTheme: false,
  hasThemeUpdate: false,
  setAppTheme: async () => ({ ok: false, message: "" }),
  applyThemeUpdate: async () => {},
});

function setHeadLink(rel: string, href: string, sizes?: string) {
  if (typeof document === "undefined") return;
  let link = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.rel = rel;
    if (sizes) link.setAttribute("sizes", sizes);
    document.head.appendChild(link);
  }
  if (link.getAttribute("href") !== href) {
    link.setAttribute("href", href);
  }
}

function applyThemeToDom(theme: AppTheme) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", THEME_META_COLORS[theme]);
  }
  setHeadLink("icon", `/icons/${theme}-192.png`, "192x192");
  setHeadLink("shortcut icon", `/icons/${theme}-192.png`);
  setHeadLink("apple-touch-icon", `/icons/${theme}-180.png`, "180x180");
  setHeadLink("manifest", `/api/manifest?theme=${theme}`);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { getIdToken } = useAuth();
  const [theme, setTheme] = useState<AppTheme>("default");
  const [updatingTheme, setUpdatingTheme] = useState(false);
  const [hasThemeUpdate, setHasThemeUpdate] = useState(false);

  // Đồng bộ state React từ data-theme / localStorage ngay trước khi trình duyệt vẽ lại
  useLayoutEffect(() => {
    try {
      const domTheme = document.documentElement.getAttribute("data-theme") as AppTheme | null;
      const cached = localStorage.getItem(THEME_CACHE_KEY) as AppTheme | null;
      const initial =
        (domTheme && VALID_THEMES.includes(domTheme) && domTheme) ||
        (cached && VALID_THEMES.includes(cached) && cached) ||
        "default";
      setTheme(initial);
      applyThemeToDom(initial);
    } catch {
      applyThemeToDom("default");
    }
  }, []);

  // Đồng bộ theme chung từ server
  useEffect(() => {
    let active = true;
    fetch("/api/theme", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { ok?: boolean; theme?: AppTheme }) => {
        if (!active || !data.ok || !data.theme || !VALID_THEMES.includes(data.theme)) return;
        const serverTheme = data.theme;
        setTheme(serverTheme);
        applyThemeToDom(serverTheme);
        try {
          const acked = localStorage.getItem(THEME_ACK_KEY) as AppTheme | null;
          if (!acked || !VALID_THEMES.includes(acked)) {
            localStorage.setItem(THEME_ACK_KEY, serverTheme);
            setHasThemeUpdate(false);
          } else {
            setHasThemeUpdate(acked !== serverTheme);
          }
          localStorage.setItem(THEME_CACHE_KEY, serverTheme);
        } catch {
          // bỏ qua lỗi storage
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const setAppTheme = useCallback(
    async (nextTheme: AppTheme) => {
      if (!VALID_THEMES.includes(nextTheme)) {
        return { ok: false, message: "Theme không hợp lệ." };
      }
      const prevTheme = theme;
      setTheme(nextTheme);
      applyThemeToDom(nextTheme);
      try {
        localStorage.setItem(THEME_CACHE_KEY, nextTheme);
        localStorage.setItem(THEME_ACK_KEY, nextTheme);
      } catch {
        // bỏ qua lỗi storage
      }
      setHasThemeUpdate(false);

      setUpdatingTheme(true);
      try {
        const token = await getIdToken();
        const res = await fetch("/api/theme", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ theme: nextTheme }),
        });
        const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
        if (!res.ok || !data.ok) {
          setTheme(prevTheme);
          applyThemeToDom(prevTheme);
          try {
            localStorage.setItem(THEME_CACHE_KEY, prevTheme);
          } catch {
            // bỏ qua lỗi storage
          }
          return { ok: false, message: data.error || "Không thể đổi giao diện." };
        }
        return { ok: true, message: data.message || "Đã đổi phong cách giao diện." };
      } catch {
        setTheme(prevTheme);
        applyThemeToDom(prevTheme);
        try {
          localStorage.setItem(THEME_CACHE_KEY, prevTheme);
        } catch {
          // bỏ qua lỗi storage
        }
        return { ok: false, message: "Lỗi kết nối khi lưu giao diện." };
      } finally {
        setUpdatingTheme(false);
      }
    },
    [theme, getIdToken]
  );

  const applyThemeUpdate = useCallback(async () => {
    try {
      localStorage.setItem(THEME_ACK_KEY, theme);
      localStorage.setItem(THEME_CACHE_KEY, theme);
    } catch {
      // bỏ qua lỗi storage
    }
    setHasThemeUpdate(false);
    applyThemeToDom(theme);
    setHeadLink("manifest", `/api/manifest?theme=${theme}&t=${Date.now()}`);
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      } catch {
        // bỏ qua lỗi cập nhật SW
      }
    }
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  }, [theme]);

  return (
    <ThemeContext.Provider
      value={{ theme, updatingTheme, hasThemeUpdate, setAppTheme, applyThemeUpdate }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
