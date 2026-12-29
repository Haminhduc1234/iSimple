import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase-admin";
import { findProvinceUnit } from "@/lib/vietnam-power-units";

export const dynamic = "force-dynamic";

export interface PowerOutageDefaults {
  provinceCode: string;
  selectedUnit: string;
  areaQuery: string;
  customerCode: string;
  updatedAt?: number;
}

const DEFAULT_CONFIG: PowerOutageDefaults = {
  provinceCode: "ninh-binh",
  selectedUnit: "Điện lực Yên Khánh",
  areaQuery: "",
  customerCode: "",
};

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
      return NextResponse.json({ ok: true, defaults: DEFAULT_CONFIG });
    }
    const snap = await admin.firestore().collection("app_settings").doc("power_outage").get();
    if (!snap.exists) {
      return NextResponse.json({ ok: true, defaults: DEFAULT_CONFIG });
    }
    const d = snap.data() || {};
    const provinceCode =
      typeof d.provinceCode === "string" && findProvinceUnit(d.provinceCode)
        ? d.provinceCode
        : DEFAULT_CONFIG.provinceCode;
    return NextResponse.json({
      ok: true,
      defaults: {
        provinceCode,
        selectedUnit: typeof d.selectedUnit === "string" && d.selectedUnit.trim() ? d.selectedUnit : "all",
        areaQuery: typeof d.areaQuery === "string" ? d.areaQuery : "",
        customerCode: typeof d.customerCode === "string" ? d.customerCode : "",
        updatedAt: typeof d.updatedAt === "number" ? d.updatedAt : undefined,
      },
    });
  } catch (err) {
    console.error("Lỗi đọc cấu hình mặc định lịch cắt điện:", err);
    return NextResponse.json({ ok: true, defaults: DEFAULT_CONFIG });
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
      return NextResponse.json({ ok: false, error: "Thiếu token xác thực." }, { status: 401 });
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
        { ok: false, error: "Chỉ Admin mới có quyền lưu địa chỉ mặc định chung." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as Partial<PowerOutageDefaults>;
    const provinceCode = (body.provinceCode || "").trim().toLowerCase();
    if (!findProvinceUnit(provinceCode)) {
      return NextResponse.json(
        { ok: false, error: "Tỉnh/thành phố mặc định không hợp lệ." },
        { status: 400 }
      );
    }

    const payload: PowerOutageDefaults & { updatedBy: string; updatedAt: number } = {
      provinceCode,
      selectedUnit: typeof body.selectedUnit === "string" && body.selectedUnit.trim() ? body.selectedUnit.trim() : "all",
      areaQuery: typeof body.areaQuery === "string" ? body.areaQuery.trim() : "",
      customerCode:
        typeof body.customerCode === "string"
          ? body.customerCode.toUpperCase().replace(/\s+/g, "")
          : "",
      updatedBy: decoded.uid,
      updatedAt: Date.now(),
    };

    await db.collection("app_settings").doc("power_outage").set(payload, { merge: true });

    return NextResponse.json({
      ok: true,
      defaults: payload,
      message: "Đã lưu địa chỉ mặc định cho mọi thiết bị.",
    });
  } catch (err) {
    console.error("Lỗi lưu cấu hình mặc định lịch cắt điện:", err);
    return NextResponse.json(
      { ok: false, error: "Không thể lưu cấu hình mặc định." },
      { status: 500 }
    );
  }
}
