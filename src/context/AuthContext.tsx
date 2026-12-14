"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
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
  baseSalary?: number,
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
    baseSalary,
    updatedAt: Date.now(),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(!isFirebaseConfigured);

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

    let unsubUserDoc: (() => void) | undefined;

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = undefined;
      }

      if (fbUser) {
        const isSuper = isSuperAdminEmail(fbUser.email);
        let resolvedRole: UserRole = isSuper ? "super_admin" : "member";

        // Đọc cache nhẹ để hiển thị UI ngay lập tức, không chờ round-trip Firestore
        let cached: Partial<UserProfile> = {};
        if (typeof window !== "undefined") {
          try {
            const rawCache = localStorage.getItem(USER_CACHE_KEY);
            if (rawCache) {
              const parsed = JSON.parse(rawCache) as UserProfile;
              if (parsed.uid === fbUser.uid) cached = parsed;
            }
          } catch {
            // bỏ qua lỗi cache
          }
        }

        if (!isSuper && (cached.role === "admin" || cached.role === "super_admin")) {
          resolvedRole = cached.role;
        }

        setUser(
          mapFirebaseUser(
            fbUser,
            resolvedRole,
            cached.familyId,
            cached.familyName,
            cached.baseSalary,
            cached.displayName,
            cached.email
          )
        );
        setIsDemoMode(false);
        setLoading(false);

        if (db) {
          const userRef = doc(db, "users", fbUser.uid);
          // Lắng nghe realtime (1 listener duy nhất thay cho getDoc + onSnapshot)
          let didSyncMeta = false;
          unsubUserDoc = onSnapshot(
            userRef,
            (docSnap) => {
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
                typeof d?.baseSalary === "number" ? d.baseSalary : undefined,
                d?.displayName || undefined,
                d?.email || undefined
              );
              setUser(nextProfile);

              if (typeof window !== "undefined") {
                try {
                  localStorage.setItem(USER_CACHE_KEY, JSON.stringify(nextProfile));
                } catch {
                  // ignore quota error
                }
              }

              if (!didSyncMeta) {
                didSyncMeta = true;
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
            },
            (err) => console.error("Lỗi lắng nghe hồ sơ user:", err)
          );
        }
      } else {
        if (typeof window !== "undefined") {
          localStorage.removeItem(USER_CACHE_KEY);
        }
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      if (unsubUserDoc) unsubUserDoc();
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

    // Gỡ FCM token của thiết bị này khỏi tài khoản trước khi đăng xuất
    const uid = auth?.currentUser?.uid || user?.uid;
    const savedToken =
      typeof window !== "undefined" ? localStorage.getItem("isimple_fcm_token") : null;
    if (typeof window !== "undefined") {
      localStorage.removeItem("isimple_fcm_token");
    }

    if (isFirebaseConfigured && db && uid) {
      try {
        const messaging = await getFirebaseMessaging();
        if (messaging) {
          await deleteToken(messaging).catch(() => {});
        }
        await setDoc(
          doc(db, "users", uid),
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
    }

    if (auth) {
      await firebaseSignOut(auth);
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
