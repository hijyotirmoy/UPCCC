"use client";

import React from "react";

export const AmbientBackground: React.FC = () => {
  return (
    <div className="fixed inset-0 pointer-events-none -z-10 overflow-hidden">
      {/* Light background base */}
      <div className="absolute inset-0 bg-[#f8fafc] dark:bg-[#080c14] transition-colors duration-300" />

      {/* Subtle grid/dot pattern */}
      <div className="absolute inset-0 light-dot-pattern opacity-60 dark:opacity-30" />

      {/* Soft gradient accent for Light mode */}
      <div className="dark:hidden absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[500px] bg-blue-100/50 rounded-full blur-[140px] pointer-events-none" />
      <div className="dark:hidden absolute top-40 right-[-100px] w-[600px] h-[600px] bg-indigo-50/60 rounded-full blur-[150px] pointer-events-none" />

      {/* Dark mode glow orbs */}
      <div className="hidden dark:block absolute -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[500px] bg-indigo-600/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="hidden dark:block absolute top-20 right-[-100px] w-[500px] h-[500px] bg-sky-500/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="hidden dark:block absolute bottom-[-100px] left-[-100px] w-[600px] h-[600px] bg-purple-600/10 rounded-full blur-[160px] pointer-events-none" />
    </div>
  );
};
