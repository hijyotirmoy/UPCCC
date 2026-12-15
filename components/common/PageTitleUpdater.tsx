"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export const PAGE_TITLES: Record<string, string> = {
  "/": "Calls Dashboard",
  "/dashboard": "Dashboard",
  "/admin-dashboard": "Calls Dashboard",
  "/dhwani-crm": "Dhwani CRM",
  "/dhwani": "Dhwani CRM",
  "/czentrix": "C-Zentrix",
  "/crm-plus-czentrix": "CRM + Czentrix",
  "/campaign": "Campaign",
  "/agent-analytics": "Agent Analytics",
  "/survey-data": "Survey Data",
  "/survey": "Survey Data",
  "/explorer": "Survey Data",
  "/upload": "Upload",
  "/ingest": "Upload",
  "/privacy": "Data & Privacy",
  "/data-privacy": "Data & Privacy",
  "/contact": "Contact Us",
  "/contact-us": "Contact Us",
  "/terms": "Terms & Conditions",
  "/profile": "Profile",
  "/settings": "Settings",
  "/studio": "Dashboard Studio",
};

export default function PageTitleUpdater() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;
    const normalized = pathname.endsWith("/") && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
    const title = PAGE_TITLES[normalized] || "Dashboard";
    if (typeof document !== "undefined") {
      document.title = title;
    }
  }, [pathname]);

  return null;
}
