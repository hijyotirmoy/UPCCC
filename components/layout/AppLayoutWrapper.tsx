"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useSidebar } from "@/context/SidebarContext";
import { Navbar } from "@/components/layout/Navbar";
import { AmbientBackground } from "@/components/ui/AmbientBackground";
import AppLoader from "@/components/common/AppLoader";
import PageTitleUpdater from "@/components/common/PageTitleUpdater";

export default function AppLayoutWrapper({ children }: { children: React.ReactNode }) {
  const { sidebarOpen } = useSidebar();
  const pathname = usePathname();
  const [routeProgress, setRouteProgress] = useState<number>(0);

  useEffect(() => {
    setRouteProgress(35);
    const t1 = setTimeout(() => setRouteProgress(85), 60);
    const t2 = setTimeout(() => setRouteProgress(100), 180);
    const t3 = setTimeout(() => setRouteProgress(0), 340);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [pathname]);

  return (
    <>
      <PageTitleUpdater />
      <AppLoader />
      {/* Smooth Top Route Transition Progress Bar */}
      {routeProgress > 0 && (
        <div className="fixed top-0 left-0 right-0 z-[9999] h-[3px] pointer-events-none">
          <div
            className="h-full bg-gradient-to-r from-[#065fd4] via-teal-400 to-indigo-500 transition-all duration-150 ease-out shadow-xs shadow-blue-500/40"
            style={{ width: `${routeProgress}%` }}
          />
        </div>
      )}
      <AmbientBackground />
      <Navbar />

      {/* Main Content Area - Squeezes with lg:pl-64 in lockstep cubic-bezier curve; pt-[68px] keeps content below fixed 56px header (matching EKMS 3.0) */}
      <main
        className={`relative z-10 flex-1 w-full overflow-x-hidden transition-[padding-left] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] min-h-[calc(100vh-56px)] pt-[68px] pb-8 ${
          sidebarOpen ? "lg:pl-64" : "lg:pl-0"
        }`}
      >
        <div key={pathname} className="w-full px-4 sm:px-8 lg:px-10 min-w-0 animate-in fade-in duration-200">
          {children}
        </div>
      </main>
    </>
  );
}
