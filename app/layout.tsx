import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { AuthProvider } from "@/context/AuthContext";
import { ToastProvider } from "@/context/ToastContext";
import { SidebarProvider } from "@/context/SidebarContext";
import AppLayoutWrapper from "@/components/layout/AppLayoutWrapper";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Official UP CCC (Uttar Pradesh Care Coordination Centre) platform for Beneficiary Survey data tracking, telecaller performance, and dynamic dashboard intelligence.",
  keywords: [
    "UP CCC",
    "Uttar Pradesh Care Coordination Centre",
    "Tele-calling Analytics",
    "Beneficiary Survey",
    "Dashboard",
  ],
  icons: {
    icon: "/favicon.png",
    shortcut: "/favicon.png",
    apple: "/favicon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="light overflow-x-hidden max-w-full" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.png" type="image/png" sizes="any" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700;900&display=swap"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (typeof window !== 'undefined') {
                window.addEventListener('error', function(e) {
                  if (e && e.message && (e.message.includes('startTime') || e.message.includes('reportAllChanges'))) {
                    e.stopImmediatePropagation();
                    e.preventDefault();
                    return true;
                  }
                }, true);
              }
            `,
          }}
        />
      </head>
      <body className="bg-[#f8fafc] dark:bg-[#080c14] text-slate-900 dark:text-slate-100 min-h-screen flex flex-col font-sans antialiased selection:bg-blue-500/20 selection:text-[#065fd4] overflow-x-hidden max-w-full">
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <SidebarProvider>
                <AppLayoutWrapper>
                  {children}
                </AppLayoutWrapper>
              </SidebarProvider>
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
