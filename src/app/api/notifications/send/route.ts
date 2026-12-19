import { NextRequest, NextResponse } from "next/server";
import { cleanupInvalidFcmTokens, getFirebaseAdmin } from "@/lib/firebase-admin";

interface SendNotificationBody {
  title: string;
  body: string;
  targetUserId: string; // "all" hoặc uid
  targetUserIds?: string[]; // danh sách nhiều uid khi gửi cho một vài người
  familyId?: string;
  tokens?: string[];
  excludeToken?: string;
  notifType?: "transaction" | "calendar_event" | "notification";
  refId?: string;
  eventDate?: string;
  senderName?: string;
  priority?: string;
}

export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json()) as SendNotificationBody;
    const {
      title,
      body,
      targetUserId,
      targetUserIds,
      familyId = "",
      tokens,
      excludeToken,
      notifType = "notification",
      refId = "",
      eventDate = "",
      senderName = "",
      priority = "normal",
    } = payload;

    if (!title?.trim() || !body?.trim()) {
      return NextResponse.json(
        { ok: false, error: "Tiêu đề và nội dung thông báo không được để trống." },
        { status: 400 }
      );
    }

    const admin = getFirebaseAdmin();
    if (!admin) {
      return NextResponse.json({
        ok: true,
        pushSent: false,
        message:
          "Đã lưu thông báo In-App. Chưa cấu hình Firebase Admin SDK nên chưa gửi Web Push FCM.",
      });
    }

    const authHeader = request.headers.get("authorization") || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!idToken) {
      return NextResponse.json(
        { ok: false, error: "Thiếu token xác thực." },
        { status: 401 }
      );
    }

    let senderUid = "";
    try {
      const decoded = await admin.auth().verifyIdToken(idToken);
      senderUid = decoded.uid || "";
    } catch {
      return NextResponse.json(
        { ok: false, error: "Token xác thực không hợp lệ hoặc đã hết hạn." },
        { status: 401 }
      );
    }

    const db = admin.firestore();
    const collectedTokens = new Set<string>(
      Array.isArray(tokens) ? tokens.filter(Boolean) : []
    );

    const addDocTokens = (data: FirebaseFirestore.DocumentData | undefined) => {
      if (!data) return;
      if (typeof data.fcmToken === "string" && data.fcmToken.length > 0) {
        collectedTokens.add(data.fcmToken);
      }
      if (Array.isArray(data.fcmTokens)) {
        for (const t of data.fcmTokens) {
          if (typeof t === "string" && t.length > 0) {
            collectedTokens.add(t);
          }
        }
      }
    };

    if (collectedTokens.size === 0) {
      if (Array.isArray(targetUserIds) && targetUserIds.length > 0) {
        const uniqueIds = Array.from(
          new Set(targetUserIds.filter((uid) => Boolean(uid) && uid !== senderUid))
        );
        const docs = await Promise.all(
          uniqueIds.map((uid) => db.collection("users").doc(uid).get())
        );
        for (const userDoc of docs) {
          addDocTokens(userDoc.data());
        }
      } else if (targetUserId.startsWith("family:")) {
        const famId = targetUserId.slice("family:".length);
        const snap = await db.collection("users").where("familyId", "==", famId).get();
        snap.forEach((doc) => {
          if (doc.id !== senderUid) addDocTokens(doc.data());
        });
      } else if (targetUserId === "all") {
        const snap = familyId
          ? await db.collection("users").where("familyId", "==", familyId).get()
          : await db.collection("users").get();
        snap.forEach((doc) => {
          if (doc.id !== senderUid) addDocTokens(doc.data());
        });
      } else if (targetUserId !== senderUid) {
        const userDoc = await db.collection("users").doc(targetUserId).get();
        addDocTokens(userDoc.data());
      }
    }

    if (excludeToken) {
      collectedTokens.delete(excludeToken);
    }

    const targetTokens = Array.from(collectedTokens);

    if (targetTokens.length === 0) {
      return NextResponse.json({
        ok: true,
        pushSent: false,
        message: "Đã lưu thông báo (chưa có thiết bị khác bật nhận Push).",
      });
    }

    const pushTag = `isimple-${Date.now()}`;
    const linkParams = new URLSearchParams({
      notifTitle: title.trim(),
      notifBody: body.trim(),
      notifType,
      ...(refId ? { refId } : {}),
      ...(eventDate ? { eventDate } : {}),
      ...(senderName ? { notifSender: senderName } : {}),
      ...(priority ? { notifPriority: priority } : {}),
    });
    const targetLink = `/?${linkParams.toString()}`;

    const response = await admin.messaging().sendEachForMulticast({
      tokens: targetTokens,
      notification: {
        title: title.trim(),
        body: body.trim(),
      },
      data: {
        title: title.trim(),
        body: body.trim(),
        targetUserId,
        tag: pushTag,
        notifType,
        refId: refId || "",
        eventDate: eventDate || "",
        senderId: senderUid,
        senderName: senderName || "",
        priority: priority || "normal",
      },
      webpush: {
        headers: {
          Urgency: "high",
        },
        notification: {
          title: title.trim(),
          body: body.trim(),
          icon: "/icon-192.png",
          badge: "/icon-192.png",
          tag: pushTag,
        },
        fcmOptions: {
          link: targetLink,
        },
      },
    });

    if (response.failureCount > 0) {
      await cleanupInvalidFcmTokens(admin, targetTokens, response);
    }

    return NextResponse.json({
      ok: true,
      pushSent: response.successCount > 0,
      successCount: response.successCount,
      failureCount: response.failureCount,
      message: `Đã gửi Push tới ${response.successCount}/${targetTokens.length} thiết bị.`,
    });
  } catch (error) {
    console.error("Lỗi API gửi thông báo:", error);
    return NextResponse.json(
      { ok: false, error: "Không thể xử lý gửi thông báo." },
      { status: 500 }
    );
  }
}
