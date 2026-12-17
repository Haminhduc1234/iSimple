import { NextRequest, NextResponse } from "next/server";
import { cleanupInvalidFcmTokens, getFirebaseAdmin } from "@/lib/firebase-admin";
import { convertSolar2Lunar, doesEventOccurOnDate } from "@/lib/lunar";

function getTodayISOInVN(): string {
  const now = new Date();
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const y = vnTime.getUTCFullYear();
  const m = String(vnTime.getUTCMonth() + 1).padStart(2, "0");
  const d = String(vnTime.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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
    const todayISO = getTodayISOInVN();
    const [y, m, d] = todayISO.split("-").map(Number);
    const [lunarDay, lunarMonth, , isLeap] = convertSolar2Lunar(d, m, y);
    const todayLunar = { lunarDay, lunarMonth, isLeap };

    const [exactSnap, solarRecSnap, lunarRecSnap] = await Promise.all([
      db.collection("calendar_events").where("date", "==", todayISO).get(),
      db.collection("calendar_events").where("isSolarRecurring", "==", true).get(),
      db.collection("calendar_events").where("isLunarRecurring", "==", true).get(),
    ]);

    const eventDocsMap = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
    for (const snap of [exactSnap, solarRecSnap, lunarRecSnap]) {
      snap.forEach((docSnap) => {
        if (!eventDocsMap.has(docSnap.id)) {
          const data = docSnap.data() as {
            date: string;
            isSolarRecurring?: boolean;
            isLunarRecurring?: boolean;
            lunarDay?: number;
            lunarMonth?: number;
          };
          if (doesEventOccurOnDate(data, todayISO, todayLunar)) {
            eventDocsMap.set(docSnap.id, docSnap);
          }
        }
      });
    }

    const matchedDocs = Array.from(eventDocsMap.values());

    if (matchedDocs.length === 0) {
      return NextResponse.json({
        ok: true,
        date: todayISO,
        remindedCount: 0,
        message: "Không có sự kiện nào trong ngày hôm nay.",
      });
    }

    let remindedCount = 0;

    for (const evDoc of matchedDocs) {
      const ev = evDoc.data() as {
        userId: string;
        familyId?: string;
        title: string;
        note?: string;
        date: string;
      };

      const targetUserId = ev.familyId ? `family:${ev.familyId}` : ev.userId;

      // Tránh nhắc trùng nếu hôm nay đã tạo thông báo nhắc sự kiện này
      const existingSnap = await db
        .collection("notifications")
        .where("refId", "==", evDoc.id)
        .where("eventDate", "==", todayISO)
        .limit(1)
        .get();

      const alreadyReminded = existingSnap.docs.some(
        (d) => d.data().senderId === "system-cron"
      );
      if (alreadyReminded) continue;

      const tokensSet = new Set<string>();
      if (ev.familyId) {
        const famUsersSnap = await db
          .collection("users")
          .where("familyId", "==", ev.familyId)
          .get();
        famUsersSnap.forEach((u) => {
          collectTokensFromUserDoc(u.data()).forEach((t) => tokensSet.add(t));
        });
      } else if (ev.userId) {
        const uDoc = await db.collection("users").doc(ev.userId).get();
        collectTokensFromUserDoc(uDoc.data()).forEach((t) => tokensSet.add(t));
      }

      const title = `Nhắc lịch hôm nay: ${ev.title}`;
      const body = ev.note?.trim()
        ? ev.note.trim()
        : `Sự kiện diễn ra hôm nay (${todayISO.split("-").reverse().join("/")}).`;

      const tokens = Array.from(tokensSet);
      let pushSent = false;
      let pushResult = "Đã lưu nhắc lịch In-App";

      if (tokens.length > 0) {
        const tag = `isimple-reminder-${evDoc.id}`;
        const link = `/?notifTitle=${encodeURIComponent(title)}&notifBody=${encodeURIComponent(
          body
        )}&notifType=calendar_event&refId=${encodeURIComponent(evDoc.id)}&eventDate=${encodeURIComponent(
          todayISO
        )}`;
        const pushRes = await admin.messaging().sendEachForMulticast({
          tokens,
          notification: { title, body },
          data: {
            title,
            body,
            targetUserId,
            tag,
            notifType: "calendar_event",
            refId: evDoc.id,
            eventDate: todayISO,
            senderName: "Nhắc lịch",
            priority: "important",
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
        if (pushRes.failureCount > 0) {
          await cleanupInvalidFcmTokens(admin, tokens, pushRes);
        }
      }

      await db.collection("notifications").add({
        title,
        body,
        senderId: "system-cron",
        senderName: "Nhắc lịch tự động",
        targetUserId,
        targetUserName: ev.familyId ? "Gia đình" : "Cá nhân",
        ...(ev.familyId ? { familyId: ev.familyId } : {}),
        priority: "important",
        readBy: [],
        notifType: "calendar_event",
        refId: evDoc.id,
        eventDate: todayISO,
        createdAt: Date.now(),
        pushSent,
        pushResult,
      });

      remindedCount++;
    }

    return NextResponse.json({
      ok: true,
      date: todayISO,
      remindedCount,
    });
  } catch (err) {
    console.error("Cron event-reminders error:", err);
    return NextResponse.json(
      { ok: false, error: "Lỗi xử lý nhắc lịch sự kiện tự động." },
      { status: 500 }
    );
  }
}
