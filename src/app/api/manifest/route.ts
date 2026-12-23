import { NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase-admin";
import { AppTheme } from "@/types";

export const dynamic = "force-dynamic";

const VALID_THEMES: AppTheme[] = ["default", "christmas", "tet"];

const THEME_COLORS: Record<AppTheme, { theme: string; bg: string }> = {
  default: { theme: "#2563eb", bg: "#f1f5f9" },
  christmas: { theme: "#15803d", bg: "#ecfdf5" },
  tet: { theme: "#d22630", bg: "#fffbeb" },
};

async function readCurrentTheme(): Promise<AppTheme> {
  try {
    const admin = getFirebaseAdmin();
    if (!admin) return "default";
    const snap = await admin.firestore().collection("app_settings").doc("appearance").get();
    const raw = snap.exists ? snap.data()?.theme : "default";
    return VALID_THEMES.includes(raw) ? raw : "default";
  } catch {
    return "default";
  }
}

export async function GET() {
  const theme = await readCurrentTheme();
  const colors = THEME_COLORS[theme];

  const manifest = {
    id: "/",
    name: "iSimple — Lịch Âm Dương & Thu Chi",
    short_name: "iSimple",
    description: "Xem lịch âm dương, quản lý thu chi hàng ngày và nhận thông báo đẩy",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: colors.bg,
    theme_color: colors.theme,
    orientation: "portrait-primary",
    icons: [
      {
        src: `/icons/${theme}-192.png`,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `/icons/${theme}-192-maskable.png`,
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: `/icons/${theme}-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `/icons/${theme}-512-maskable.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
