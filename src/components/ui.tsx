"use client";

import Link from "next/link";
import { addDays, prettyDay } from "@/lib/day";

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-zinc-900/80 p-4 ring-1 ring-white/5 ${className}`}>{children}</div>;
}

export function Button({ children, variant = "primary", className = "", ...rest }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const styles = {
    primary: "bg-indigo-500 text-white hover:bg-indigo-400",
    ghost: "bg-zinc-800 text-zinc-100 hover:bg-zinc-700",
    danger: "bg-red-600/80 text-white hover:bg-red-500",
  }[variant];
  return (
    <button {...rest}
      className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-40 ${styles} ${className}`}>
      {children}
    </button>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props}
    className={`w-full rounded-xl bg-zinc-800 px-3 py-2.5 text-sm text-white outline-none ring-1 ring-white/10 focus:ring-indigo-500 ${props.className ?? ""}`} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props}
    className={`w-full rounded-xl bg-zinc-800 px-3 py-2.5 text-sm text-white outline-none ring-1 ring-white/10 focus:ring-indigo-500 ${props.className ?? ""}`} />;
}

export function Label({ children }: { children: React.ReactNode }) {
  return <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-400">{children}</label>;
}

export function PageTitle({ title, back }: { title: string; back?: string }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      {back && <Link href={back} className="text-indigo-400">‹ Back</Link>}
      <h1 className="text-2xl font-bold">{title}</h1>
    </div>
  );
}

export function ErrorText({ error }: { error: string | null }) {
  return error ? <p className="mt-2 text-sm text-red-400">{error}</p> : null;
}

/** Today / Yesterday switch: only these two days are editable. */
export function DayPicker({ today, value, onChange }: { today: string; value: string; onChange: (d: string) => void }) {
  const yesterday = addDays(today, -1);
  return (
    <div className="mb-4 flex gap-2">
      {[today, yesterday].map((d) => (
        <button key={d} onClick={() => onChange(d)}
          className={`flex-1 rounded-xl px-3 py-2 text-sm ${value === d ? "bg-indigo-500 text-white" : "bg-zinc-800 text-zinc-300"}`}>
          {d === today ? "Today" : "Yesterday"} · {prettyDay(d)}
        </button>
      ))}
    </div>
  );
}

export function Avatar({ url, name, size = 40 }: { url: string | null; name: string; size?: number }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={name} width={size} height={size}
      className="rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <div className="flex items-center justify-center rounded-full bg-indigo-500/30 font-bold text-indigo-200"
      style={{ width: size, height: size, fontSize: size / 2.5 }}>
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}
