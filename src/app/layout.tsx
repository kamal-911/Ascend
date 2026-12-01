import type { Metadata, Viewport } from "next";
import "./globals.css";
import { RegisterSW } from "@/components/RegisterSW";

export const metadata: Metadata = {
  title: "Ascend",
  description: "Track deep work, prayers, sleep, gym and diet. Level up together.",
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "Ascend", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-dvh bg-black text-zinc-100 antialiased">
        <RegisterSW />
        {children}
      </body>
    </html>
  );
}
