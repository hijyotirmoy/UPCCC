"use client";

import React, { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  X,
  Users,
  Lock,
  Shield,
  ShieldAlert,
  Crown,
  ChevronRight,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

export const LoginModal: React.FC = () => {
  const { showLoginModal, closeLoginModal, loginWithFirebase, user, logout } = useAuth();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user && showLoginModal) {
      closeLoginModal();
    }
  }, [user, showLoginModal, closeLoginModal]);

  useEffect(() => {
    if (showLoginModal) {
      setErrorMsg(null);
      setIdentifier("");
      setPassword("");
      setShowPassword(false);
    }
  }, [showLoginModal]);

  if (!showLoginModal || user) return null;

  const handleClose = () => {
    closeLoginModal();
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setErrorMsg("Please enter both your email address and password.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await loginWithFirebase(identifier.trim(), password.trim(), "Admin");
      // Vanish the popup modal immediately upon successful authentication
      handleClose();
    } catch (err: any) {
      setIsSubmitting(false);
      setErrorMsg(err.message || "Authentication failed. Only registered Admins can sign in.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-[390px] bg-white dark:bg-slate-950 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 animate-in zoom-in-95 duration-150 text-slate-900 dark:text-slate-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={handleClose}
          aria-label="Close dialog"
          className="absolute top-5 right-5 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* ================= CREDENTIALS SIGN IN FORM ================= */}
          <div className="text-center pt-2 pb-1">
            {/* Top Round Icon (Lock inside blue circle) */}
            <div className="w-14 h-14 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#065fd4] dark:text-blue-400 flex items-center justify-center mx-auto mb-3 shadow-2xs">
              <Lock className="w-7 h-7 stroke-[1.8]" />
            </div>

            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Sign In as Admin
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-5">
              Enter your registered work credentials
            </p>

            {/* Error Message */}
            {errorMsg && (
              <div className="p-2.5 mb-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2 text-left animate-in fade-in">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Credentials Form */}
            <form onSubmit={handleSubmit} className="space-y-4 text-left">
              <div>
                <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  EMAIL ADDRESS
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    required
                    placeholder="name@piramalswasthya.org"
                    className="w-full px-3.5 py-2.5 pr-10 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#065fd4] focus:ring-1 focus:ring-[#065fd4] transition-all font-medium"
                  />
                  <Mail className="w-4 h-4 text-teal-600 dark:text-teal-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  PASSWORD
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="Enter password"
                    className="w-full px-3.5 py-2.5 pr-10 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#065fd4] focus:ring-1 focus:ring-[#065fd4] transition-all font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 p-1 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Action Button: Sign In */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 rounded-xl bg-[#2563eb] hover:bg-blue-700 text-xs font-bold text-white shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Signing In...</span>
                    </>
                  ) : (
                    <span>Sign In</span>
                  )}
                </button>
              </div>
            </form>
          </div>
      </div>
    </div>
  );
};
