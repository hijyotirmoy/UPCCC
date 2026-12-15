"use client";

import React from "react";

interface AuthGuardProps {
  children: React.ReactNode;
  pageTitle?: string;
  requireMasterAdmin?: boolean;
}

export const AuthGuard: React.FC<AuthGuardProps> = ({ children }) => {
  return <>{children}</>;
};
