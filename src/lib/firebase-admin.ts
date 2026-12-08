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
