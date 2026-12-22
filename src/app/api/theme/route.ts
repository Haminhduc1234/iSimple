import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase-admin";
import { AppTheme } from "@/types";

const VALID_THEMES: AppTheme[] = ["default", "christmas", "tet"];

function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const raw = process.env.NEXT_PUBLIC_ADMIN_EMAILS || "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

export async function GET() {
  try {
    const admin = getFirebaseAdmin();
    if (!admin) {
      return NextResponse.json({ ok: true, theme: "default" as AppTheme });
    }
    const snap = await admin.firestore().collection("app_settings").doc("appearance").get();
    const rawTheme = snap.exists ? snap.data()?.theme : "default";
    const theme: AppTheme = VALID_THEMES.includes(rawTheme) ? rawTheme : "default";
    return NextResponse.json({ ok: true, theme });
  } catch (err) {
    console.error("Lỗi đọc theme:", err);
    return NextResponse.json({ ok: true, theme: "default" as AppTheme });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = getFirebaseAdmin();
    if (!admin) {
      return NextResponse.json(
        { ok: false, error: "Chưa cấu hình Firebase Admin SDK." },
        { status: 500 }
      );
    }

    const authHeader = request.headers.get("authorization") || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!idToken) {
      return NextResponse.json(
        { ok: false, error: "Thiếu token xác thực." },
        { status: 401 }
      );
    }

    let decoded;
    try {
      decoded = await admin.auth().verifyIdToken(idToken);
    } catch {
      return NextResponse.json(
        { ok: false, error: "Token xác thực không hợp lệ hoặc đã hết hạn." },
        { status: 401 }
      );
    }

    const db = admin.firestore();
    const userDoc = await db.collection("users").doc(decoded.uid).get();
    const userRole = userDoc.exists ? userDoc.data()?.role : undefined;
    const isAllowed =
      userRole === "super_admin" ||
      userRole === "admin" ||
      isSuperAdminEmail(decoded.email);

    if (!isAllowed) {
      return NextResponse.json(
        { ok: false, error: "Chỉ Admin mới có quyền đổi phong cách giao diện." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as { theme?: string };
    if (!body.theme || !VALID_THEMES.includes(body.theme as AppTheme)) {
      return NextResponse.json(
        { ok: false, error: "Theme không hợp lệ." },
        { status: 400 }
      );
    }

    const theme = body.theme as AppTheme;
    await db
      .collection("app_settings")
      .doc("appearance")
      .set(
        {
          theme,
          updatedBy: decoded.uid,
          updatedAt: Date.now(),
        },
        { merge: true }
      );

    return NextResponse.json({ ok: true, theme, message: "Đã cập nhật phong cách giao diện." });
  } catch (err) {
    console.error("Lỗi lưu theme:", err);
    return NextResponse.json(
      { ok: false, error: "Không thể lưu phong cách giao diện." },
      { status: 500 }
    );
  }
}
