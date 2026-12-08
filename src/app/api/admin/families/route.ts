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

async function verifySuperAdmin(request: NextRequest) {
  const admin = getFirebaseAdmin();
  if (!admin) {
    return {
      error: NextResponse.json(
        { ok: false, error: "Chưa cấu hình Firebase Admin SDK." },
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
    let callerName = decoded.name || decoded.email || "Super Admin";

    const snap = await db.collection("users").doc(decoded.uid).get();
    if (snap.exists) {
      const data = snap.data();
      if (data?.displayName) callerName = data.displayName;
      if (!isSuper && data?.role === "super_admin") {
        callerRole = "super_admin";
      }
    }

    if (callerRole !== "super_admin") {
      return {
        error: NextResponse.json(
          { ok: false, error: "Chỉ Super Admin mới có quyền quản lý gia đình." },
          { status: 403 }
        ),
      };
    }

    return { admin, db, callerUid: decoded.uid, callerName };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Token không hợp lệ.";
    return {
      error: NextResponse.json({ ok: false, error: msg }, { status: 401 }),
    };
  }
}

export async function POST(request: NextRequest) {
  const authResult = await verifySuperAdmin(request);
  if ("error" in authResult) return authResult.error;
  const { db, callerUid, callerName } = authResult;

  try {
    const { name, memberIds } = (await request.json()) as {
      name?: string;
      memberIds?: string[];
    };

    if (!name?.trim()) {
      return NextResponse.json(
        { ok: false, error: "Tên gia đình không được để trống." },
        { status: 400 }
      );
    }

    const cleanMembers = Array.from(new Set(Array.isArray(memberIds) ? memberIds : []));
    const now = Date.now();
    const familyRef = db.collection("families").doc();
    const familyData = {
      id: familyRef.id,
      name: name.trim(),
      memberIds: cleanMembers,
      createdBy: callerUid,
      createdByName: callerName,
      createdAt: now,
      updatedAt: now,
    };

    const batch = db.batch();
    batch.set(familyRef, familyData);

    // Gỡ thành viên khỏi gia đình cũ (nếu có) và gán vào gia đình mới
    if (cleanMembers.length > 0) {
      const allFamiliesSnap = await db.collection("families").get();
      allFamiliesSnap.forEach((fDoc) => {
        const fData = fDoc.data();
        const existing: string[] = Array.isArray(fData.memberIds) ? fData.memberIds : [];
        const filtered = existing.filter((uid) => !cleanMembers.includes(uid));
        if (filtered.length !== existing.length) {
          batch.update(fDoc.ref, { memberIds: filtered, updatedAt: now });
        }
      });

      for (const uid of cleanMembers) {
        batch.set(
          db.collection("users").doc(uid),
          { familyId: familyRef.id, familyName: name.trim(), updatedAt: now },
          { merge: true }
        );
      }
    }

    await batch.commit();

    return NextResponse.json({
      ok: true,
      family: familyData,
      message: "Đã tạo gia đình và cập nhật thành viên.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Không thể tạo gia đình.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  const authResult = await verifySuperAdmin(request);
  if ("error" in authResult) return authResult.error;
  const { db } = authResult;

  try {
    const { id, name, memberIds } = (await request.json()) as {
      id?: string;
      name?: string;
      memberIds?: string[];
    };

    if (!id || !name?.trim()) {
      return NextResponse.json(
        { ok: false, error: "Thiếu ID hoặc tên gia đình." },
        { status: 400 }
      );
    }

    const familyRef = db.collection("families").doc(id);
    const snap = await familyRef.get();
    if (!snap.exists) {
      return NextResponse.json({ ok: false, error: "Không tìm thấy gia đình." }, { status: 404 });
    }

    const oldMembers: string[] = Array.isArray(snap.data()?.memberIds)
      ? snap.data()!.memberIds
      : [];
    const nextMembers = Array.from(new Set(Array.isArray(memberIds) ? memberIds : []));
    const removedMembers = oldMembers.filter((uid) => !nextMembers.includes(uid));
    const now = Date.now();

    const batch = db.batch();
    batch.update(familyRef, {
      name: name.trim(),
      memberIds: nextMembers,
      updatedAt: now,
    });

    // Nếu thành viên mới đang ở gia đình khác thì gỡ ra
    if (nextMembers.length > 0) {
      const allFamiliesSnap = await db.collection("families").get();
      allFamiliesSnap.forEach((fDoc) => {
        if (fDoc.id === id) return;
        const fData = fDoc.data();
        const existing: string[] = Array.isArray(fData.memberIds) ? fData.memberIds : [];
        const filtered = existing.filter((uid) => !nextMembers.includes(uid));
        if (filtered.length !== existing.length) {
          batch.update(fDoc.ref, { memberIds: filtered, updatedAt: now });
        }
      });
    }

    for (const uid of removedMembers) {
      batch.set(
        db.collection("users").doc(uid),
        { familyId: null, familyName: null, updatedAt: now },
        { merge: true }
      );
    }

    for (const uid of nextMembers) {
      batch.set(
        db.collection("users").doc(uid),
        { familyId: id, familyName: name.trim(), updatedAt: now },
        { merge: true }
      );
    }

    await batch.commit();

    return NextResponse.json({
      ok: true,
      message: "Đã cập nhật gia đình và danh sách thành viên.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Không thể cập nhật gia đình.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const authResult = await verifySuperAdmin(request);
  if ("error" in authResult) return authResult.error;
  const { db } = authResult;

  try {
    const { id } = (await request.json()) as { id?: string };
    if (!id) {
      return NextResponse.json({ ok: false, error: "Thiếu ID gia đình." }, { status: 400 });
    }

    const familyRef = db.collection("families").doc(id);
    const snap = await familyRef.get();
    if (!snap.exists) {
      return NextResponse.json({ ok: false, error: "Không tìm thấy gia đình." }, { status: 404 });
    }

    const oldMembers: string[] = Array.isArray(snap.data()?.memberIds)
      ? snap.data()!.memberIds
      : [];
    const now = Date.now();
    const batch = db.batch();

    for (const uid of oldMembers) {
      batch.set(
        db.collection("users").doc(uid),
        { familyId: null, familyName: null, updatedAt: now },
        { merge: true }
      );
    }
    batch.delete(familyRef);
    await batch.commit();

    return NextResponse.json({
      ok: true,
      message: "Đã xóa gia đình.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Không thể xóa gia đình.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
