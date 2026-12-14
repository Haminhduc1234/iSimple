import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase-admin";
import { formatVND } from "@/lib/format";

function getVNNowParts() {
  const now = new Date();
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const y = vnTime.getUTCFullYear();
  const m = vnTime.getUTCMonth() + 1;
  const d = vnTime.getUTCDate();
  const hh = String(vnTime.getUTCHours()).padStart(2, "0");
  const mm = String(vnTime.getUTCMinutes()).padStart(2, "0");
  return {
    todayISO: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    todayUtcMs: Date.UTC(y, m - 1, d),
    currentHHmm: `${hh}:${mm}`,
  };
}

function calcSavingsInVN(
  principal: number,
  annualRate: number,
  startDate: string,
  todayUtcMs: number
) {
  const [y, m, d] = startDate.split("-").map(Number);
  if (!y || !m || !d || principal <= 0 || annualRate < 0) {
    return { dailyInterest: 0, interest: 0, total: Math.max(0, principal) };
  }
  const startUtcMs = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((todayUtcMs - startUtcMs) / 86400000);
  const days = Math.max(0, diffDays);
  const dailyInterest =
    diffDays >= 0 ? Math.round((principal * (annualRate / 100)) / 365) : 0;
  const interest = Math.round(principal * (annualRate / 100) * (days / 365));
  return { dailyInterest, interest, total: principal + interest };
}

function collectTokensFromUserDoc(data: FirebaseFirestore.DocumentData | undefined): string[] {
  if (!data) return [];
  const set = new Set<string>();
  if (typeof data.fcmToken === "string" && data.fcmToken) set.add(data.fcmToken);
  if (Array.isArray(data.fcmTokens)) {
    for (const t of data.fcmTokens) {
      if (typeof t === "string" && t) set.add(t);
    }
  }
  return Array.from(set);
}

export async function GET(request: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (cronSecret) {
      const authHeader = request.headers.get("authorization");
      if (authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
      }
    }

    const admin = getFirebaseAdmin();
    if (!admin) {
      return NextResponse.json({
        ok: false,
        error: "Firebase Admin SDK chưa được cấu hình.",
      });
    }

    const db = admin.firestore();
    const { todayISO, todayUtcMs, currentHHmm } = getVNNowParts();

    const savingsSnap = await db
      .collection("savings_accounts")
      .where("notifyEnabled", "==", true)
      .get();

    if (savingsSnap.empty) {
      return NextResponse.json({
        ok: true,
        date: todayISO,
        time: currentHHmm,
        sentCount: 0,
        message: "Chưa có tài khoản tiết kiệm nào bật thông báo hàng ngày.",
      });
    }

    let sentCount = 0;
    let skippedAlreadyNotifiedToday = 0;
    let skippedBeforeTime = 0;

    for (const accDoc of savingsSnap.docs) {
      const acc = accDoc.data() as {
        name?: string;
        principal?: number;
        annualRate?: number;
        startDate?: string;
        familyId?: string | null;
        userId?: string;
        notifyTime?: string;
        lastNotifiedDate?: string;
      };

      const notifyTime = acc.notifyTime || "08:00";
      if (acc.lastNotifiedDate === todayISO) {
        skippedAlreadyNotifiedToday++;
        continue;
      }
      if (currentHHmm < notifyTime) {
        skippedBeforeTime++;
        continue;
      }

      const familyId = acc.familyId || null;
      const userId = acc.userId || "";
      if (!familyId && !userId) continue;

      const calc = calcSavingsInVN(
        acc.principal || 0,
        acc.annualRate || 0,
        acc.startDate || todayISO,
        todayUtcMs
      );

      const tokensSet = new Set<string>();
      if (familyId) {
        const usersSnap = await db.collection("users").where("familyId", "==", familyId).get();
        usersSnap.forEach((u) => {
          collectTokensFromUserDoc(u.data()).forEach((t) => tokensSet.add(t));
        });
      } else {
        const uDoc = await db.collection("users").doc(userId).get();
        collectTokensFromUserDoc(uDoc.data()).forEach((t) => tokensSet.add(t));
      }

      const accName = acc.name?.trim() || "Tài khoản tiết kiệm";
      const targetUserId = familyId ? `family:${familyId}` : userId;
      const title = `Lãi tiết kiệm (${accName}): +${formatVND(calc.dailyInterest)}`;
      const body = `Lãi cộng hôm nay: +${formatVND(calc.dailyInterest)} • Tổng lãi tích lũy: +${formatVND(
        calc.interest
      )} • Tổng gốc + lãi: ${formatVND(calc.total)}`;

      const tokens = Array.from(tokensSet);
      let pushSent = false;
      let pushResult = "Đã lưu thông báo In-App";

      if (tokens.length > 0) {
        const tag = `isimple-savings-${accDoc.id}-${todayISO}`;
        const link = `/?notifTitle=${encodeURIComponent(title)}&notifBody=${encodeURIComponent(
          body
        )}&notifType=notification`;
        const pushRes = await admin.messaging().sendEachForMulticast({
          tokens,
          notification: { title, body },
          data: {
            title,
            body,
            targetUserId,
            tag,
            notifType: "notification",
            refId: accDoc.id,
            eventDate: todayISO,
            senderName: "Tiết kiệm",
            priority: "normal",
          },
          webpush: {
            headers: { Urgency: "high" },
            notification: {
              title,
              body,
              icon: "/icon-192.png",
              badge: "/icon-192.png",
              tag,
            },
            fcmOptions: { link },
          },
        });
        pushSent = pushRes.successCount > 0;
        pushResult = `Đã gửi Push tới ${pushRes.successCount}/${tokens.length} thiết bị.`;
      }

      await db.collection("notifications").add({
        title,
        body,
        senderId: "system-savings",
        senderName: "Tiết kiệm tự động",
        targetUserId,
        targetUserName: familyId ? "Gia đình" : "Cá nhân",
        ...(familyId ? { familyId } : {}),
        priority: "normal",
        readBy: [],
        notifType: "notification",
        createdAt: Date.now(),
        pushSent,
        pushResult,
      });

      await accDoc.ref.update({
        lastNotifiedDate: todayISO,
        lastNotifiedAt: Date.now(),
      });

      sentCount++;
    }

    return NextResponse.json({
      ok: true,
      date: todayISO,
      time: currentHHmm,
      enabledAccounts: savingsSnap.size,
      sentCount,
      skippedAlreadyNotifiedToday,
      skippedBeforeTime,
    });
  } catch (err) {
    console.error("Cron savings-interest error:", err);
    return NextResponse.json(
      { ok: false, error: "Lỗi xử lý thông báo lãi tiết kiệm tự động." },
      { status: 500 }
    );
  }
}
