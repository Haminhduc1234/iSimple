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
import { doc, setDoc } from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";
import { UserProfile } from "@/types";

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  isDemoMode: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, name: string) => Promise<void>;
  enterDemoMode: (name?: string) => void;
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
  signOut: async () => {},
});

const DEMO_USER_KEY = "isimple_demo_user";

function mapFirebaseUser(fbUser: User): UserProfile {
  return {
    uid: fbUser.uid,
    email: fbUser.email || "",
    displayName: fbUser.displayName || fbUser.email?.split("@")[0] || "Người dùng",
    photoURL: fbUser.photoURL || undefined,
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
            displayName: "Người dùng Demo",
            role: "admin",
            updatedAt: Date.now(),
          });
        }
      } else {
        const defaultDemo: UserProfile = {
          uid: "demo-user-01",
          email: "demo@isimple.app",
          displayName: "Người dùng Demo",
          role: "admin",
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
      if (fbUser) {
        const profile = mapFirebaseUser(fbUser);
        setUser(profile);
        setIsDemoMode(false);
        if (db) {
          try {
            await setDoc(
              doc(db, "users", fbUser.uid),
              {
                uid: profile.uid,
                email: profile.email,
                displayName: profile.displayName,
                photoURL: profile.photoURL || null,
                updatedAt: Date.now(),
              },
              { merge: true }
            );
          } catch (err) {
            console.error("Không thể đồng bộ hồ sơ user lên Firestore:", err);
          }
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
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

  const enterDemoMode = (name = "Người dùng Demo") => {
    const demoUser: UserProfile = {
      uid: "demo-user-01",
      email: "demo@isimple.app",
      displayName: name,
      role: "admin",
      updatedAt: Date.now(),
    };
    setIsDemoMode(true);
    setUser(demoUser);
    if (typeof window !== "undefined") {
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify(demoUser));
    }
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
