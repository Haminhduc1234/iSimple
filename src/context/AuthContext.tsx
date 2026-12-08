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
import { doc, getDoc, onSnapshot, setDoc } from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";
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
        if (db) {
          try {
            const userRef = doc(db, "users", fbUser.uid);
            const snap = await getDoc(userRef);
            const existingData = snap.exists() ? snap.data() : undefined;
            const existingRole = existingData?.role as UserRole | undefined;
            if (!isSuper && (existingRole === "admin" || existingRole === "super_admin")) {
              resolvedRole = existingRole;
            }

            const profile = mapFirebaseUser(
              fbUser,
              resolvedRole,
              existingData?.familyId || undefined,
              existingData?.familyName || undefined,
              typeof existingData?.baseSalary === "number" ? existingData.baseSalary : undefined,
              existingData?.displayName || undefined,
              existingData?.email || undefined
            );
            setUser(profile);
            setIsDemoMode(false);

            await setDoc(
              userRef,
              {
                uid: profile.uid,
                email: profile.email,
                displayName: profile.displayName,
                photoURL: profile.photoURL || null,
                ...(!snap.exists() ? { role: resolvedRole } : {}),
                updatedAt: Date.now(),
              },
              { merge: true }
            );

            // Lắng nghe thay đổi familyId / role realtime
            unsubUserDoc = onSnapshot(userRef, (docSnap) => {
              if (!docSnap.exists()) return;
              const d = docSnap.data();
              const nextRole: UserRole = isSuper
                ? "super_admin"
                : d.role === "admin" || d.role === "super_admin"
                ? d.role
                : "member";
              setUser(
                mapFirebaseUser(
                  fbUser,
                  nextRole,
                  d.familyId || undefined,
                  d.familyName || undefined,
                  typeof d.baseSalary === "number" ? d.baseSalary : undefined,
                  d.displayName || undefined,
                  d.email || undefined
                )
              );
            });
          } catch (err) {
            console.error("Không thể đồng bộ hồ sơ user lên Firestore:", err);
            setUser(mapFirebaseUser(fbUser, resolvedRole));
            setIsDemoMode(false);
          }
        } else {
          setUser(mapFirebaseUser(fbUser, resolvedRole));
          setIsDemoMode(false);
        }
      } else {
        setUser(null);
      }
      setLoading(false);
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
    if (isDemoMode) {
      if (typeof window !== "undefined") {
        localStorage.removeItem(DEMO_USER_KEY);
      }
      setUser(null);
      return;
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
