import * as admin from "firebase-admin";

export function getFirebaseAdmin() {
  try {
    if (!admin.apps?.length) {
      const projectId =
        process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
      const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
      const rawKey = process.env.FIREBASE_PRIVATE_KEY?.trim();
      const privateKey = rawKey
        ?.replace(/^["']|["']$/g, "")
        .replace(/\\n/g, "\n");

      if (!projectId || !clientEmail || !privateKey) {
        return null;
      }

      admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail,
          privateKey,
        }),
      });
    }

    return admin;
  } catch (err) {
    console.error("Lỗi khởi tạo Firebase Admin SDK:", err);
    return null;
  }
}

const INVALID_FCM_ERROR_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

/**
 * Xóa các FCM token đã hết hạn / không còn hợp lệ khỏi collection `users`.
 */
export async function cleanupInvalidFcmTokens(
  adminSdk: typeof admin,
  tokens: string[],
  batchResponse: admin.messaging.BatchResponse
) {
  try {
    const deadTokens: string[] = [];
    batchResponse.responses.forEach((resp, idx) => {
      if (!resp.success && resp.error && INVALID_FCM_ERROR_CODES.has(resp.error.code)) {
        const tok = tokens[idx];
        if (tok) deadTokens.push(tok);
      }
    });
    if (deadTokens.length === 0) return;

    const db = adminSdk.firestore();
    const deadSet = new Set(deadTokens);
    const affectedUserIds = new Set<string>();

    // Truy vấn theo từng nhóm tối đa 10 phần tử cho array-contains-any
    for (let i = 0; i < deadTokens.length; i += 10) {
      const chunk = deadTokens.slice(i, i + 10);
      const [arrSnap, singleSnap] = await Promise.all([
        db.collection("users").where("fcmTokens", "array-contains-any", chunk).get(),
        db.collection("users").where("fcmToken", "in", chunk).get(),
      ]);

      const batch = db.batch();
      let ops = 0;

      const handleDoc = (docSnap: FirebaseFirestore.QueryDocumentSnapshot) => {
        if (affectedUserIds.has(docSnap.id)) return;
        affectedUserIds.add(docSnap.id);
        const data = docSnap.data();
        const patch: Record<string, unknown> = {
          fcmTokens: adminSdk.firestore.FieldValue.arrayRemove(...deadTokens),
        };
        if (typeof data.fcmToken === "string" && deadSet.has(data.fcmToken)) {
          patch.fcmToken = null;
        }
        batch.update(docSnap.ref, patch);
        ops++;
      };

      arrSnap.forEach(handleDoc);
      singleSnap.forEach(handleDoc);

      if (ops > 0) {
        await batch.commit();
      }
    }
  } catch (err) {
    console.error("Lỗi dọn FCM token hết hạn:", err);
  }
}
