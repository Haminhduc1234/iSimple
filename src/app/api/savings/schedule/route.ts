import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase-admin";

async function authenticateCaller(request: NextRequest) {
  const admin = getFirebaseAdmin();
  if (!admin) return { error: "Firebase Admin SDK chưa được cấu hình.", status: 500 };

  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return { error: "Thiếu token xác thực.", status: 401 };
  }

  try {
    const idToken = authHeader.slice(7);
    const decoded = await admin.auth().verifyIdToken(idToken);
    const userDoc = await admin.firestore().collection("users").doc(decoded.uid).get();
    const userData = userDoc.data() || {};
    const familyId =
      typeof userData.familyId === "string" && userData.familyId.trim()
        ? userData.familyId.trim()
        : null;
    const displayName =
      typeof userData.displayName === "string" && userData.displayName.trim()
        ? userData.displayName.trim()
        : decoded.name || decoded.email || "Thành viên";

    return {
      admin,
      uid: decoded.uid,
      familyId,
      displayName,
    };
  } catch {
    return { error: "Phiên đăng nhập không hợp lệ.", status: 401 };
  }
}

function getScheduleDocId(uid: string, familyId: string | null) {
  return familyId ? `savings_family_${familyId}` : `savings_user_${uid}`;
}

export async function GET(request: NextRequest) {
  const auth = await authenticateCaller(request);
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  try {
    const docId = getScheduleDocId(auth.uid, auth.familyId);
    const snap = await auth.admin.firestore().collection("app_settings").doc(docId).get();
    const data = snap.exists ? snap.data() : undefined;
    return NextResponse.json({
      ok: true,
      enabled: Boolean(data?.enabled),
      notifyTime:
        typeof data?.notifyTime === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(data.notifyTime)
          ? data.notifyTime
          : "08:00",
    });
  } catch (err) {
    console.error("GET savings schedule error:", err);
    return NextResponse.json(
      { ok: false, error: "Không thể đọc cài đặt lịch báo lãi." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await authenticateCaller(request);
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  try {
    const body = (await request.json()) as { enabled?: boolean; notifyTime?: string };
    const enabled = Boolean(body.enabled);
    const notifyTime = typeof body.notifyTime === "string" ? body.notifyTime.trim() : "08:00";

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(notifyTime)) {
      return NextResponse.json(
        { ok: false, error: "Thời gian không hợp lệ (định dạng HH:mm)." },
        { status: 400 }
      );
    }

    const docId = getScheduleDocId(auth.uid, auth.familyId);
    await auth.admin
      .firestore()
      .collection("app_settings")
      .doc(docId)
      .set(
        {
          type: "savings_interest",
          enabled,
          notifyTime,
          familyId: auth.familyId,
          userId: auth.uid,
          updatedByName: auth.displayName,
          updatedAt: Date.now(),
        },
        { merge: true }
      );

    return NextResponse.json({
      ok: true,
      enabled,
      notifyTime,
      message: enabled
        ? `Đã bật thông báo lãi tiết kiệm hàng ngày lúc ${notifyTime}.`
        : "Đã tắt thông báo lãi tiết kiệm hàng ngày.",
    });
  } catch (err) {
    console.error("POST savings schedule error:", err);
    return NextResponse.json(
      { ok: false, error: "Không thể lưu cài đặt lịch báo lãi." },
      { status: 500 }
    );
  }
}
