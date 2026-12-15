"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { auth } from "@/lib/firebase";
import { sendPasswordResetEmail } from "firebase/auth";
import {
  User,
  Camera,
  Edit2,
  Key,
  LogOut,
  Shield,
  ShieldCheck,
  Crown,
  X,
  Mail,
} from "lucide-react";

export default function ProfilePage() {
  const { user, updateUserProfile, logout, openLoginModal, isMasterAdmin } = useAuth();
  const router = useRouter();

  // Modals for editing fields
  const [nameModalOpen, setNameModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [nameSaving, setNameSaving] = useState(false);

  // Status message alerts
  const [alertMsg, setAlertMsg] = useState<{ title: string; desc: string; type: "success" | "error" } | null>(null);

  // Auto-dismiss floating alert toast
  useEffect(() => {
    if (alertMsg) {
      const timer = setTimeout(() => setAlertMsg(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [alertMsg]);

  // Handle Photo Upload with fast client-side resizing
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setAlertMsg({
        title: "File Too Large",
        desc: "Please upload an image smaller than 5MB.",
        type: "error",
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement("canvas");
        const maxSize = 256;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.85);
          try {
            await updateUserProfile({ photoURL: compressedDataUrl });
            setAlertMsg({
              title: "Photo Updated",
              desc: "Your profile avatar has been saved.",
              type: "success",
            });
          } catch (err: any) {
            setAlertMsg({
              title: "Update Failed",
              desc: err.message || "Unable to update avatar photo.",
              type: "error",
            });
          }
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  // Handle Name Save
  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setNameSaving(true);
    try {
      await updateUserProfile({ name: newName.trim() });
      setNameModalOpen(false);
      setAlertMsg({
        title: "Name Updated",
        desc: `Display name updated to "${newName.trim()}".`,
        type: "success",
      });
    } catch (err: any) {
      setAlertMsg({
        title: "Error",
        desc: err.message || "Failed to save name.",
        type: "error",
      });
    } finally {
      setNameSaving(false);
    }
  };

  // Password reset email
  const handlePasswordReset = async () => {
    if (!auth || !user?.email) return;
    try {
      await sendPasswordResetEmail(auth, user.email);
      setAlertMsg({
        title: "Password Reset Sent",
        desc: `Instructions have been sent to ${user.email}.`,
        type: "success",
      });
    } catch (err: any) {
      setAlertMsg({
        title: "Reset Failed",
        desc: err.message || "Could not send reset email.",
        type: "error",
      });
    }
  };

  // Sign out cleanly
  const handleSignOut = async () => {
    await logout();
    router.push("/");
  };

  if (!user) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4 text-center px-4">
        <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
          <User className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">You are not signed in</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
          Sign in with your EKMS Data credentials to view and manage your profile.
        </p>
        <button
          onClick={() => openLoginModal()}
          className="px-6 py-2.5 bg-[#065fd4] hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const accountId = user.accountId || "UPCCC001";

  return (
    <div className="space-y-6 sm:space-y-8 max-w-4xl mx-auto pb-12 animate-in fade-in duration-150">
      {/* Floating Notification Toast */}
      {alertMsg && (
        <div
          className={`fixed top-20 right-4 sm:right-6 z-50 max-w-sm p-4 rounded-2xl shadow-xl border text-xs flex items-start justify-between gap-3 animate-in slide-in-from-top-3 duration-200 ${
            alertMsg.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/80 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/80 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200"
          }`}
        >
          <div className="space-y-0.5">
            <h4 className="font-bold text-sm leading-tight">{alertMsg.title}</h4>
            <p className="opacity-90">{alertMsg.desc}</p>
          </div>
          <button
            onClick={() => setAlertMsg(null)}
            className="p-1 hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Clean Profile Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
        {/* Top Header Card */}
        <div className="p-8 text-center bg-gradient-to-b from-slate-50/80 to-white dark:from-slate-800/40 dark:to-slate-900 border-b border-slate-100 dark:border-slate-800 space-y-4">
          {/* Avatar with Camera upload */}
          <div className="relative w-28 h-28 mx-auto group">
            <div className="w-full h-full rounded-full bg-[#065fd4] text-white text-3xl font-extrabold flex items-center justify-center overflow-hidden border-4 border-white dark:border-slate-800 shadow-md">
              {user.photoURL ? (
                <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                (user.name || user.email || "U").charAt(0).toUpperCase()
              )}
            </div>
            <label
              htmlFor="profilePhotoInput"
              className="absolute bottom-0 right-0 p-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-full shadow-md cursor-pointer transition-transform hover:scale-110"
              title="Upload New Photo"
            >
              <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <input
                id="profilePhotoInput"
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </label>
          </div>

          {/* Name & Account ID */}
          <div className="space-y-1">
            <button
              onClick={() => {
                setNewName(user.name || "");
                setNameModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 text-xl font-extrabold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
              title="Click to edit name"
            >
              <span>{user.name || user.email.split("@")[0]}</span>
              <Edit2 className="w-3.5 h-3.5 text-slate-400" />
            </button>
            <div className="text-xs text-slate-400 font-medium">{user.email}</div>
          </div>

          {/* Badges */}
          <div className="flex items-center justify-center gap-2 pt-1 font-mono">
            <span className="text-xs font-bold px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-full border border-slate-200 dark:border-slate-700">
              {accountId}
            </span>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900/60 shadow-2xs">
              <ShieldCheck className="w-3.5 h-3.5 text-[#065fd4]" />
              <span>ADMIN</span>
            </span>
          </div>
        </div>

        {/* Identity & Account Details List */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs sm:text-sm">
          {/* Account ID */}
          <div className="p-4 sm:p-5 flex items-center justify-between">
            <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
              <User className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="font-semibold">Account ID</span>
            </div>
            <span className="font-mono font-extrabold text-slate-900 dark:text-white text-xs sm:text-sm">
              {accountId}
            </span>
          </div>

          {/* Email */}
          <div className="p-4 sm:p-5 flex items-center justify-between">
            <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="font-semibold">Email Address</span>
            </div>
            <span className="font-medium text-slate-800 dark:text-slate-200">{user.email}</span>
          </div>

          {/* Security & Password Reset */}
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
              <Key className="w-4 h-4 text-blue-600 shrink-0" />
              <div>
                <span className="font-semibold block">Password &amp; Security</span>
              </div>
            </div>
            <button
              onClick={handlePasswordReset}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer self-start sm:self-auto"
            >
              Send Reset Email
            </button>
          </div>
        </div>

        {/* Footer with Sign Out */}
        <div className="p-4 sm:p-6 bg-slate-50/60 dark:bg-slate-800/30 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end">
          <button
            onClick={handleSignOut}
            className="flex items-center gap-2 px-5 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-900/60 rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* ================= EDIT NAME MODAL ================= */}
      {nameModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in"
          onClick={() => setNameModalOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Edit Display Name</h3>
              <button
                onClick={() => setNameModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveName} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNameModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={nameSaving}
                  className="px-4 py-1.5 rounded-xl text-xs font-bold text-white bg-[#065fd4] hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  {nameSaving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
