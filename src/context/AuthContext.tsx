"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from "firebase/auth";
import { arrayRemove, doc, onSnapshot, setDoc } from "firebase/firestore";
import { deleteToken } from "firebase/messaging";
import { auth, db, getFirebaseMessaging, isFirebaseConfigured } from "@/lib/firebase";
import { UserProfile, UserRole } from "@/types";

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  isDemoMode: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, name: string) => Promise<void>;
  enterDemoMode: (name?: string) => void;
  getIdToken: () => Promise<string | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  isDemoMode: false,
  signInWithGoogle: async () => {},
  signInWithEmail: async () => {},
  registerWithEmail: async () => {},
  enterDemoMode: () => {},
  getIdToken: async () => null,
  signOut: async () => {},
});

const DEMO_USER_KEY = "isimple_demo_user";
const USER_CACHE_KEY = "isimple_user_cache";

function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const raw = process.env.NEXT_PUBLIC_ADMIN_EMAILS || "";
  const adminList = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return adminList.includes(email.toLowerCase());
}

function mapFirebaseUser(
  fbUser: User,
  role: UserRole = "member",
  familyId?: string,
  familyName?: string,
  displayName?: string,
  email?: string
): UserProfile {
  const resolvedEmail = email || fbUser.email || "";
  return {
    uid: fbUser.uid,
    email: resolvedEmail,
    displayName: displayName || fbUser.displayName || resolvedEmail.split("@")[0] || "Người dùng",
    photoURL: fbUser.photoURL || undefined,
    role,
    familyId,
    familyName,
    updatedAt: Date.now(),
  };
}

function isSameUserProfile(a: UserProfile | null, b: UserProfile | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.uid === b.uid &&
    a.email === b.email &&
    a.displayName === b.displayName &&
    a.photoURL === b.photoURL &&
    a.role === b.role &&
    a.familyId === b.familyId &&
    a.familyName === b.familyName
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(!isFirebaseConfigured);
  const unsubUserDocRef = useRef<(() => void) | undefined>(undefined);
  const isSigningOutRef = useRef(false);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setIsDemoMode(true);
      const saved = typeof window !== "undefined" ? localStorage.getItem(DEMO_USER_KEY) : null;
      if (saved) {
        try {
          setUser(JSON.parse(saved));
        } catch {
          setUser({
            uid: "demo-user-01",
            email: "demo@isimple.app",
            displayName: "Super Admin Demo",
            role: "super_admin",
            updatedAt: Date.now(),
          });
        }
      } else {
        const defaultDemo: UserProfile = {
          uid: "demo-user-01",
          email: "demo@isimple.app",
          displayName: "Super Admin Demo",
          role: "super_admin",
          updatedAt: Date.now(),
        };
        setUser(defaultDemo);
        if (typeof window !== "undefined") {
          localStorage.setItem(DEMO_USER_KEY, JSON.stringify(defaultDemo));
        }
      }
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubUserDocRef.current) {
        unsubUserDocRef.current();
        unsubUserDocRef.current = undefined;
      }

      if (fbUser) {
        if (isSigningOutRef.current) {
          return;
        }

        const isSuper = isSuperAdminEmail(fbUser.email);
        let resolvedRole: UserRole = isSuper ? "super_admin" : "member";

        // Đọc cache nhẹ để hiển thị UI ngay lập tức nếu đã có cache của đúng user này
        let cached: Partial<UserProfile> = {};
        let hasCache = false;
        if (typeof window !== "undefined") {
          try {
            const rawCache = localStorage.getItem(USER_CACHE_KEY);
            if (rawCache) {
              const parsed = JSON.parse(rawCache) as UserProfile;
              if (parsed.uid === fbUser.uid) {
                cached = parsed;
                hasCache = true;
              }
            }
          } catch {
            // bỏ qua lỗi cache
          }
        }

        if (!isSuper && (cached.role === "admin" || cached.role === "super_admin")) {
          resolvedRole = cached.role;
        }

        setIsDemoMode(false);
        if (hasCache || !db) {
          const initialProfile = mapFirebaseUser(
            fbUser,
            resolvedRole,
            cached.familyId,
            cached.familyName,
            cached.displayName,
            cached.email
          );
          setUser((prev) => (isSameUserProfile(prev, initialProfile) ? prev : initialProfile));
          setLoading(false);
        }

        if (db) {
          const userRef = doc(db, "users", fbUser.uid);
          // Lắng nghe realtime (1 listener duy nhất thay cho getDoc + onSnapshot)
          let didSyncMeta = false;
          unsubUserDocRef.current = onSnapshot(
            userRef,
            (docSnap) => {
              if (isSigningOutRef.current) return;

              const d = docSnap.exists() ? docSnap.data() : undefined;
              const nextRole: UserRole = isSuper
                ? "super_admin"
                : d?.role === "admin" || d?.role === "super_admin"
                ? d.role
                : "member";

              const nextProfile = mapFirebaseUser(
                fbUser,
                nextRole,
                d?.familyId || undefined,
                d?.familyName || undefined,
                d?.displayName || undefined,
                d?.email || undefined
              );
              setUser((prev) => (isSameUserProfile(prev, nextProfile) ? prev : nextProfile));
              setLoading(false);

              if (typeof window !== "undefined") {
                try {
                  localStorage.setItem(USER_CACHE_KEY, JSON.stringify(nextProfile));
                } catch {
                  // ignore quota error
                }
              }

              if (!didSyncMeta) {
                didSyncMeta = true;
                const needsMetaSync =
                  !docSnap.exists() ||
                  d?.email !== nextProfile.email ||
                  d?.displayName !== nextProfile.displayName ||
                  (d?.photoURL || null) !== (nextProfile.photoURL || null);

                if (needsMetaSync) {
                  setDoc(
                    userRef,
                    {
                      uid: nextProfile.uid,
                      email: nextProfile.email,
                      displayName: nextProfile.displayName,
                      photoURL: nextProfile.photoURL || null,
                      ...(!docSnap.exists() ? { role: nextRole } : {}),
                      updatedAt: Date.now(),
                    },
                    { merge: true }
                  ).catch((err) => console.error("Không thể đồng bộ hồ sơ user:", err));
                }
              }
            },
            (err) => {
              console.error("Lỗi lắng nghe hồ sơ user:", err);
              if (!isSigningOutRef.current) {
                const fallbackProfile = mapFirebaseUser(fbUser, resolvedRole);
                setUser((prev) => (isSameUserProfile(prev, fallbackProfile) ? prev : fallbackProfile));
                setLoading(false);
              }
            }
          );
        }
      } else {
        isSigningOutRef.current = false;
        if (typeof window !== "undefined") {
          localStorage.removeItem(USER_CACHE_KEY);
        }
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      if (unsubUserDocRef.current) {
        unsubUserDocRef.current();
        unsubUserDocRef.current = undefined;
      }
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = async () => {
    if (!auth) return;
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    if (!auth) return;
    await signInWithEmailAndPassword(auth, email, password);
  };

  const registerWithEmail = async (email: string, password: string, name: string) => {
    if (!auth) return;
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName: name });
    setUser(mapFirebaseUser(cred.user));
  };

  const enterDemoMode = (name = "Super Admin Demo") => {
    const demoUser: UserProfile = {
      uid: "demo-user-01",
      email: "demo@isimple.app",
      displayName: name,
      role: "super_admin",
      updatedAt: Date.now(),
    };
    setIsDemoMode(true);
    setUser(demoUser);
    if (typeof window !== "undefined") {
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify(demoUser));
    }
  };

  const getIdToken = async (): Promise<string | null> => {
    if (!auth?.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  const signOut = async () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem(USER_CACHE_KEY);
    }
    if (isDemoMode) {
      if (typeof window !== "undefined") {
        localStorage.removeItem(DEMO_USER_KEY);
      }
      setUser(null);
      return;
    }

    // Ngắt listener hồ sơ user ngay lập tức để tránh trigger reload UI khi đang đăng xuất
    isSigningOutRef.current = true;
    if (unsubUserDocRef.current) {
      unsubUserDocRef.current();
      unsubUserDocRef.current = undefined;
    }
    setLoading(true);

    // Gỡ FCM token của thiết bị này khỏi tài khoản trước khi đăng xuất (giới hạn thời gian chờ)
    const uid = auth?.currentUser?.uid || user?.uid;
    const savedToken =
      typeof window !== "undefined" ? localStorage.getItem("isimple_fcm_token") : null;
    if (typeof window !== "undefined") {
      localStorage.removeItem("isimple_fcm_token");
    }

    try {
      if (isFirebaseConfigured && db && uid) {
        const cleanupFcm = async () => {
          try {
            const messaging = await getFirebaseMessaging();
            if (messaging) {
              await deleteToken(messaging).catch(() => {});
            }
            await setDoc(
              doc(db!, "users", uid),
              {
                ...(savedToken ? { fcmTokens: arrayRemove(savedToken) } : {}),
                fcmToken: null,
                updatedAt: Date.now(),
              },
              { merge: true }
            ).catch(() => {});
          } catch {
            // Bỏ qua lỗi dọn token để không chặn thao tác đăng xuất
          }
        };
        await Promise.race([
          cleanupFcm(),
          new Promise<void>((resolve) => setTimeout(resolve, 1500)),
        ]);
      }

      if (auth) {
        await firebaseSignOut(auth);
      }
    } finally {
      isSigningOutRef.current = false;
      setUser(null);
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoMode,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        enterDemoMode,
        getIdToken,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
