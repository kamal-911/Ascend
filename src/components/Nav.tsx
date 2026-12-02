"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "./AppProvider";

const I = {
  today: <path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6l1.4 1.4m10 10 1.4 1.4m0-12.8L17 7m-10 10-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" />,
  track: <path d="M12 5v14M5 12h14" />,
  compete: <path d="M14.5 4h5.5v5.5M20 4l-8.5 8.5M9.5 4H4v5.5M4 4l5 5m6 6 5 5m-5 0h5v-5M4 20l5-5m-5 5h5v-5" />,
  ranks: <path d="M8 21V11H3v10h5zm6.5 0V4h-5v17h5zM21 21v-7h-5v7h5z" />,
  profile: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0" />,
  admin: <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.3 7.3 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7.3 7.3 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.3 7.3 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7.3 7.3 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z" />,
};

export function Nav() {
  const path = usePathname();
  const { profile } = useApp();
  const items = [
    { href: "/", label: "Today", icon: I.today },
    { href: "/track", label: "Track", icon: I.track },
    { href: "/compete", label: "Compete", icon: I.compete },
    { href: "/leaderboard", label: "Ranks", icon: I.ranks },
    { href: `/u/${profile.username}`, label: "Profile", icon: I.profile },
    ...(profile.role === "admin" ? [{ href: "/admin", label: "Admin", icon: I.admin }] : []),
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 px-3" style={{ paddingBottom: "max(0.6rem, env(safe-area-inset-bottom))" }}>
      <div className="mx-auto flex max-w-lg rounded-[26px] bg-[#16161c]/80 p-1.5 ring-1 ring-white/10 backdrop-blur-2xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.8)]">
        {items.map((i) => {
          const active = i.href === "/" ? path === "/" : path.startsWith(i.href);
          return (
            <Link key={i.href} href={i.href}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-[20px] py-1.5 text-[10px] font-medium transition active:scale-95 ${active ? "bg-white/[0.09] text-white" : "text-zinc-500"}`}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke={active ? "url(#nav-g)" : "currentColor"}
                strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <defs>
                  <linearGradient id="nav-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#9aa0ff" /><stop offset="1" stopColor="#c58bff" /></linearGradient>
                </defs>
                {i.icon}
              </svg>
              {i.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
