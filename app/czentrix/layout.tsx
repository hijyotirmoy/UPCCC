import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "C-Zentrix",
  description: "C-Zentrix Telephony & Agent Activity Dashboard",
};

export default function CZentrixLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
