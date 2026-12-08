import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase-admin";

interface SendNotificationBody {
  title: string;
  body: string;
  targetUserId: string; // "all" hoặc uid
  tokens?: string[];
}

export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json()) as SendNotificationBody;
    const { title, body, targetUserId, tokens } = payload;

    if (!title?.trim() || !body?.trim()) {
      return NextResponse.json(
        { ok: false, error: "Tiêu đề và nội dung thông báo không được để trống." },
        { status: 400 }
      );
    }

    const admin = getFirebaseAdmin();
    if (!admin) {
      // Vẫn trả về 200 để client lưu thông báo In-App vào Firestore/Local
      return NextResponse.json({
        ok: true,
        pushSent: false,
        message:
          "Đã lưu thông báo In-App. Chưa cấu hình FIREBASE_PRIVATE_KEY nên chưa gửi Web Push FCM.",
      });
    }

    const db = admin.firestore();
    let targetTokens: string[] = Array.isArray(tokens) ? tokens.filter(Boolean) : [];

    // Nếu client không truyền danh sách token, tự truy vấn từ collection users
    if (targetTokens.length === 0) {
      if (targetUserId === "all") {
        const snap = await db.collection("users").get();
        snap.forEach((doc) => {
          const data = doc.data();
          if (typeof data.fcmToken === "string" && data.fcmToken.length > 0) {
            targetTokens.push(data.fcmToken);
          }
        });
      } else {
        const userDoc = await db.collection("users").doc(targetUserId).get();
        const fcmToken = userDoc.data()?.fcmToken;
        if (typeof fcmToken === "string" && fcmToken.length > 0) {
          targetTokens.push(fcmToken);
        }
      }
    }

    // Loại bỏ token trùng lặp
    targetTokens = Array.from(new Set(targetTokens));

    if (targetTokens.length === 0) {
      return NextResponse.json({
        ok: true,
        pushSent: false,
        message: "Đã gửi thông báo In-App (chưa có thiết bị nào bật Push FCM).",
      });
    }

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
      },
    });

    return NextResponse.json({
      ok: true,
      pushSent: true,
      successCount: response.successCount,
      failureCount: response.failureCount,
      message: `Đã bắn Push FCM tới ${response.successCount}/${targetTokens.length} thiết bị.`,
    });
  } catch (error) {
    console.error("Lỗi API gửi thông báo:", error);
    return NextResponse.json(
      { ok: false, error: "Không thể xử lý gửi thông báo." },
      { status: 500 }
    );
  }
}
