"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "./AppProvider";

export function Nav() {
  const path = usePathname();
  const { profile } = useApp();
  const items = [
    { href: "/", label: "Today", icon: "◉" },
    { href: "/track", label: "Track", icon: "＋" },
    { href: "/compete", label: "Compete", icon: "⚔" },
    { href: "/leaderboard", label: "Ranks", icon: "▲" },
    { href: `/u/${profile.username}`, label: "Profile", icon: "☺" },
    ...(profile.role === "admin" ? [{ href: "/admin", label: "Admin", icon: "⚙" }] : []),
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-white/10 bg-black/90 backdrop-blur"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="mx-auto flex max-w-lg">
        {items.map((i) => {
          const active = i.href === "/" ? path === "/" : path.startsWith(i.href);
          return (
            <Link key={i.href} href={i.href}
              className={`flex flex-1 flex-col items-center py-2 text-xs ${active ? "text-indigo-400" : "text-zinc-500"}`}>
              <span className="text-lg leading-none">{i.icon}</span>
              {i.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
