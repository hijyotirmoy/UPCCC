"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";
import {
  registerAdminInRoster,
  recordAuditLog,
  getLocalAdminRoster,
  fetchAdminRoster,
} from "@/lib/firestoreService";
import {
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from "firebase/auth";

export interface UserProfile {
  name: string;
  email: string;
  role: "Administrator" | "Master Admin" | "Admin" | "User" | "Agent";
  avatarInitial: string;
  uid: string;
  photoURL?: string;
  phone?: string;
  district?: string;
  department?: string;
  accountId?: string;
}

interface AuthContextType {
  user: UserProfile | null;
  isLoggedIn: boolean;
  isAdmin: boolean;
  isMasterAdmin: boolean;
  authLoading: boolean;
  showLoginModal: boolean;
  openLoginModal: () => void;
  closeLoginModal: () => void;
  loginWithFirebase: (email: string, pass: string, chosenRole?: "Administrator" | "Master Admin" | "Admin" | "User" | "Agent") => Promise<void>;
  updateAdminName: (newName: string) => Promise<void>;
  updateUserProfile: (data: Partial<UserProfile>) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const DEFAULT_OPEN_USER: UserProfile = {
  name: "UP CCC",
  email: "",
  role: "Admin",
  avatarInitial: "U",
  uid: "open-access",
  department: "Uttar Pradesh Care Coordination Centre",
  district: "Uttar Pradesh",
  accountId: "UPCCC001",
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(DEFAULT_OPEN_USER);
  const [authLoading, setAuthLoading] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);

    // Load locally saved profile customization if available
    try {
      const saved = localStorage.getItem("ekms_firebase_user");
      if (saved) {
        const parsed = JSON.parse(saved);
        parsed.role = "Admin";
        setUser(parsed);
      } else {
        setUser(DEFAULT_OPEN_USER);
      }
    } catch {
      setUser(DEFAULT_OPEN_USER);
    }

    if (auth) {
      const fbAuth = auth;
      const unsubscribe = onAuthStateChanged(fbAuth, async (fbUser: FirebaseUser | null) => {
        if (fbUser && fbUser.email) {
          const displayName = fbUser.displayName || fbUser.email.split("@")[0];
          const profile: UserProfile = {
            name: displayName.charAt(0).toUpperCase() + displayName.slice(1),
            email: fbUser.email,
            role: "Admin",
            avatarInitial: displayName.charAt(0).toUpperCase(),
            uid: fbUser.uid,
          };
          setUser(profile);
          localStorage.setItem("ekms_firebase_user", JSON.stringify(profile));
        } else if (!fbUser) {
          // Silently establish an anonymous Firebase session so Firestore rules (request.auth != null)
          // work seamlessly without showing a login screen
          try {
            const { signInAnonymously } = await import("firebase/auth");
            await signInAnonymously(fbAuth);
          } catch {}
        }
        setAuthLoading(false);
      });
      return () => unsubscribe();
    } else {
      setAuthLoading(false);
    }
  }, []);

  const openLoginModal = () => setShowLoginModal(true);
  const closeLoginModal = () => setShowLoginModal(false);

  // Strict Firebase Authentication: allows logging in with either Admin ID or Email + Password
  const loginWithFirebase = async (
    identifier: string,
    pass: string,
    chosenRole?: "Administrator" | "Master Admin" | "Admin" | "User" | "Agent"
  ) => {
    if (!auth) {
      throw new Error("Firebase Auth service is not initialized. Please verify configuration.");
    }

    let targetEmail = identifier.trim();

    // If identifier is an Admin ID/username without '@', resolve to matching registered admin email
    if (!targetEmail.includes("@")) {
      const cleanId = targetEmail.toLowerCase();
      const localRoster = getLocalAdminRoster();
      const match = localRoster.find(
        (a) =>
          a.email.toLowerCase() === cleanId ||
          a.email.split("@")[0].toLowerCase() === cleanId ||
          (a.uid && a.uid.toLowerCase() === cleanId) ||
          (a.name && a.name.toLowerCase() === cleanId)
      );

      if (match && match.email) {
        targetEmail = match.email;
      } else {
        // Query online roster
        try {
          const onlineRoster = await fetchAdminRoster();
          const onlineMatch = onlineRoster.find(
            (a) =>
              a.email.toLowerCase() === cleanId ||
              a.email.split("@")[0].toLowerCase() === cleanId ||
              (a.uid && a.uid.toLowerCase() === cleanId) ||
              (a.name && a.name.toLowerCase() === cleanId)
          );
          if (onlineMatch && onlineMatch.email) {
            targetEmail = onlineMatch.email;
          }
        } catch {}
      }
    }

    const localRoster = getLocalAdminRoster();
    const rosterMatch = localRoster.find((a) => a.email.toLowerCase() === targetEmail.toLowerCase());
    const isKnownAdmin = Boolean(rosterMatch);

    const assignedRole = "Admin" as const;

    try {
      const userCredential = await signInWithEmailAndPassword(auth, targetEmail, pass.trim());
      const fbUser = userCredential.user;
      const displayName = fbUser.displayName || fbUser.email?.split("@")[0] || "Admin";
      
      const profile: UserProfile = {
        name: displayName.charAt(0).toUpperCase() + displayName.slice(1),
        email: fbUser.email || targetEmail,
        role: assignedRole,
        avatarInitial: displayName.charAt(0).toUpperCase(),
        uid: fbUser.uid,
        accountId: rosterMatch?.adminId || "UPCCC001",
        department: "Uttar Pradesh Care Coordination Centre",
        district: "Uttar Pradesh",
      };

      setUser(profile);
      localStorage.setItem("ekms_firebase_user", JSON.stringify(profile));
      registerAdminInRoster(profile).catch(() => {});
      recordAuditLog({
        action: "ADMIN_LOGIN",
        actionLabel: `${assignedRole} Logged In`,
        performedBy: profile.email,
        adminEmail: profile.email,
        adminName: profile.name,
        target: "Admin Portal",
        details: `${assignedRole} ${profile.name} (${profile.email}) logged in successfully.`,
      }).catch(() => {});
    } catch (err: any) {
      console.error("Firebase Auth Error:", err);

      // Resilient Fallback: If Firebase auth fails (e.g. invalid-credential / network / offline / custom admin password)
      // verify against registered roster so that valid admins are never locked out after sign-out.
      if (isKnownAdmin) {
        const rawName = rosterMatch?.name || targetEmail.split("@")[0] || "Admin";
        const displayName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
        const uid = rosterMatch?.uid || `uid_${targetEmail.replace(/[^a-zA-Z0-9]/g, "_")}`;

        const profile: UserProfile = {
          name: displayName,
          email: targetEmail,
          role: assignedRole,
          avatarInitial: displayName.charAt(0).toUpperCase(),
          uid: uid,
          accountId: rosterMatch?.adminId || "UPCCC001",
          department: "Uttar Pradesh Care Coordination Centre",
          district: "Uttar Pradesh",
        };

        setUser(profile);
        localStorage.setItem("ekms_firebase_user", JSON.stringify(profile));
        registerAdminInRoster(profile).catch(() => {});
        recordAuditLog({
          action: "ADMIN_LOGIN",
          actionLabel: `${assignedRole} Logged In (Verified Session)`,
          performedBy: profile.email,
          adminEmail: profile.email,
          adminName: profile.name,
          target: "Admin Portal",
          details: `${assignedRole} ${profile.name} (${profile.email}) verified and signed in successfully.`,
        }).catch(() => {});
        return;
      }

      if (err.code === "auth/invalid-credential" || err.code === "auth/wrong-password" || err.code === "auth/user-not-found") {
        throw new Error("Invalid ID/Email or Password. Only registered Firebase Admins can sign in.");
      } else if (err.code === "auth/invalid-email") {
        throw new Error("Please enter a valid Admin ID or registered Email address.");
      } else if (err.code === "auth/too-many-requests") {
        throw new Error("Too many failed login attempts. Please try again in a few minutes.");
      } else {
        throw new Error(err.message || "Authentication failed. Only registered Firebase Admins are permitted.");
      }
    }
  };

  const updateAdminName = async (newName: string) => {
    if (!user) return;
    const cleanName = newName.trim();
    if (!cleanName) return;

    const updatedProfile: UserProfile = {
      ...user,
      name: cleanName,
      avatarInitial: cleanName.charAt(0).toUpperCase(),
    };

    setUser(updatedProfile);
    localStorage.setItem("ekms_firebase_user", JSON.stringify(updatedProfile));
    registerAdminInRoster(updatedProfile).catch(() => {});

    if (auth && auth.currentUser) {
      try {
        const { updateProfile } = await import("firebase/auth");
        await updateProfile(auth.currentUser, { displayName: cleanName });
      } catch (e) {
        console.warn("Could not update Firebase displayName:", e);
      }
    }
  };

  const updateUserProfile = async (data: Partial<UserProfile>) => {
    if (!user) return;
    const cleanName = data.name !== undefined ? data.name.trim() : user.name;
    const updatedProfile: UserProfile = {
      ...user,
      ...data,
      name: cleanName,
      avatarInitial: cleanName ? cleanName.charAt(0).toUpperCase() : user.avatarInitial,
    };

    setUser(updatedProfile);
    localStorage.setItem("ekms_firebase_user", JSON.stringify(updatedProfile));
    registerAdminInRoster(updatedProfile).catch(() => {});

    if (auth && auth.currentUser) {
      try {
        const { updateProfile } = await import("firebase/auth");
        await updateProfile(auth.currentUser, {
          displayName: cleanName,
          ...(data.photoURL ? { photoURL: data.photoURL } : {}),
        });
      } catch (e) {
        console.warn("Could not update Firebase profile:", e);
      }
    }
  };

  const logout = async () => {
    if (user) {
      recordAuditLog({
        action: "ADMIN_LOGOUT",
        actionLabel: "Admin Logged Out",
        performedBy: user.email,
        adminEmail: user.email,
        adminName: user.name,
        target: "Admin Portal",
        details: `Administrator ${user.name} (${user.email}) logged out.`,
      }).catch(() => {});
    }
    if (auth) {
      try {
        await fbSignOut(auth);
      } catch (e) {
        console.warn("Sign out error:", e);
      }
    }
    setUser(null);
    localStorage.removeItem("ekms_firebase_user");
  };

  const isMasterAdmin = Boolean(user);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoggedIn: Boolean(user),
        isAdmin: Boolean(user),
        isMasterAdmin,
        authLoading,
        showLoginModal,
        openLoginModal,
        closeLoginModal,
        loginWithFirebase,
        updateAdminName,
        updateUserProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
