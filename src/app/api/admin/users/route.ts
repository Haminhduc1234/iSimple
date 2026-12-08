import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase-admin";
import { UserRole } from "@/types";

function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const raw = process.env.NEXT_PUBLIC_ADMIN_EMAILS || "";
  const list = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

async function verifyCaller(request: NextRequest) {
  const admin = getFirebaseAdmin();
  if (!admin) {
    return {
      error: NextResponse.json(
        {
          ok: false,
          error:
            "Chưa cấu hình Firebase Admin SDK (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).",
        },
        { status: 500 }
      ),
    };
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) {
    return {
      error: NextResponse.json({ ok: false, error: "Thiếu token xác thực." }, { status: 401 }),
    };
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token);
    const db = admin.firestore();
    const isSuper = isSuperAdminEmail(decoded.email);

    let callerRole: UserRole = isSuper ? "super_admin" : "member";
    if (!isSuper) {
      const snap = await db.collection("users").doc(decoded.uid).get();
      const dbRole = snap.data()?.role as UserRole | undefined;
      if (dbRole === "admin" || dbRole === "super_admin") {
        callerRole = dbRole;
      }
    }

    if (callerRole !== "super_admin" && callerRole !== "admin") {
      return {
        error: NextResponse.json(
          { ok: false, error: "Bạn không có quyền quản trị người dùng." },
          { status: 403 }
        ),
      };
    }

    return { admin, db, callerUid: decoded.uid, callerRole };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Token không hợp lệ hoặc đã hết hạn.";
    return {
      error: NextResponse.json({ ok: false, error: msg }, { status: 401 }),
    };
  }
}

export async function POST(request: NextRequest) {
  const authResult = await verifyCaller(request);
  if ("error" in authResult) return authResult.error;
  const { admin, db, callerRole } = authResult;

  try {
    const { email, password, displayName, role } = (await request.json()) as {
      email?: string;
      password?: string;
      displayName?: string;
      role?: UserRole;
    };

    if (!email?.trim() || !password || password.length < 6 || !displayName?.trim()) {
      return NextResponse.json(
        {
          ok: false,
          error: "Vui lòng nhập đầy đủ Họ tên, Email và Mật khẩu (tối thiểu 6 ký tự).",
        },
        { status: 400 }
      );
    }

    const assignedRole: UserRole =
      role === "admin" && callerRole === "super_admin" ? "admin" : "member";

    const userRecord = await admin.auth().createUser({
      email: email.trim(),
      password,
      displayName: displayName.trim(),
    });

    const profileData = {
      uid: userRecord.uid,
      email: userRecord.email || email.trim(),
      displayName: displayName.trim(),
      role: isSuperAdminEmail(email.trim()) ? "super_admin" : assignedRole,
      updatedAt: Date.now(),
    };

    await db.collection("users").doc(userRecord.uid).set(profileData, { merge: true });

    return NextResponse.json({
      ok: true,
      user: profileData,
      message: "Đã tạo tài khoản người dùng thành công trên Firebase.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Không thể tạo người dùng.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  const authResult = await verifyCaller(request);
  if ("error" in authResult) return authResult.error;
  const { admin, db, callerRole } = authResult;

  try {
    const { uid, displayName, email, password, role } = (await request.json()) as {
      uid?: string;
      displayName?: string;
      email?: string;
      password?: string;
      role?: UserRole;
    };

    if (!uid) {
      return NextResponse.json({ ok: false, error: "Thiếu UID người dùng." }, { status: 400 });
    }

    const targetSnap = await db.collection("users").doc(uid).get();
    const targetEmail = (email || targetSnap.data()?.email || "") as string;
    const targetIsSuper = isSuperAdminEmail(targetEmail);

    // Chỉ Super Admin mới được đổi role hoặc sửa Admin khác
    if (role && callerRole !== "super_admin") {
      return NextResponse.json(
        { ok: false, error: "Chỉ Super Admin mới có quyền phân quyền Admin/Member." },
        { status: 403 }
      );
    }

    const authUpdate: { displayName?: string; email?: string; password?: string } = {};
    if (displayName?.trim()) authUpdate.displayName = displayName.trim();
    if (email?.trim()) authUpdate.email = email.trim();
    if (password && password.length >= 6) authUpdate.password = password;

    if (Object.keys(authUpdate).length > 0) {
      await admin.auth().updateUser(uid, authUpdate);
    }

    const nextRole: UserRole = targetIsSuper
      ? "super_admin"
      : role === "admin" || role === "member"
      ? role
      : (targetSnap.data()?.role as UserRole) || "member";

    const firestoreUpdate: Record<string, unknown> = {
      updatedAt: Date.now(),
      role: nextRole,
    };
    if (displayName?.trim()) firestoreUpdate.displayName = displayName.trim();
    if (email?.trim()) firestoreUpdate.email = email.trim();

    await db.collection("users").doc(uid).set(firestoreUpdate, { merge: true });

    return NextResponse.json({
      ok: true,
      message: "Đã cập nhật thông tin và phân quyền người dùng.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Không thể cập nhật người dùng.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const authResult = await verifyCaller(request);
  if ("error" in authResult) return authResult.error;
  const { admin, db, callerUid, callerRole } = authResult;

  if (callerRole !== "super_admin") {
    return NextResponse.json(
      { ok: false, error: "Chỉ Super Admin mới có quyền xóa tài khoản." },
      { status: 403 }
    );
  }

  try {
    const { uid } = (await request.json()) as { uid?: string };
    if (!uid) {
      return NextResponse.json({ ok: false, error: "Thiếu UID người dùng." }, { status: 400 });
    }
    if (uid === callerUid) {
      return NextResponse.json(
        { ok: false, error: "Không thể tự xóa tài khoản đang đăng nhập." },
        { status: 400 }
      );
    }

    const targetSnap = await db.collection("users").doc(uid).get();
    if (isSuperAdminEmail(targetSnap.data()?.email)) {
      return NextResponse.json(
        { ok: false, error: "Không thể xóa tài khoản Super Admin." },
        { status: 400 }
      );
    }

    try {
      await admin.auth().deleteUser(uid);
    } catch (authErr: unknown) {
      const code = (authErr as { code?: string })?.code;
      if (code !== "auth/user-not-found") {
        throw authErr;
      }
    }

    await db.collection("users").doc(uid).delete();

    // Gỡ uid khỏi các gia đình nếu có
    const familiesSnap = await db
      .collection("families")
      .where("memberIds", "array-contains", uid)
      .get();
    if (!familiesSnap.empty) {
      const batch = db.batch();
      familiesSnap.forEach((fDoc) => {
        const current: string[] = Array.isArray(fDoc.data().memberIds)
          ? fDoc.data().memberIds
          : [];
        batch.update(fDoc.ref, {
          memberIds: current.filter((m) => m !== uid),
          updatedAt: Date.now(),
        });
      });
      await batch.commit();
    }

    return NextResponse.json({
      ok: true,
      message: "Đã xóa người dùng khỏi Firebase.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Không thể xóa người dùng.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
