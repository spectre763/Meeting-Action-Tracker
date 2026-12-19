import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Minute — Meeting Action Tracker",
  description: "Turn notes into trackable tasks.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
