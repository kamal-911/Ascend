import Link from "next/link";

// Colors match the rings on Today (Salah, Deep work, Sleep, Gym).
const items = [
  ["/track/prayers", "Prayers", "Log each of the 5 prayers", "🕌", "#338ced"],
  ["/track/deep-work", "Deep work", "Timer or add time manually", "🎯", "#e76624"],
  ["/track/sleep", "Sleep", "Bedtime and wake time", "🌙", "#00a888"],
  ["/track/gym", "Gym", "Check in at your gym", "🏋️", "#d28e05"],
  ["/track/diet", "Diet", "Type a food, get calories and macros", "🥗", "#71717a"],
  ["/track/weight", "Weight", "Private weight log", "⚖️", "#71717a"],
  ["/track/hobbies", "Hobbies", "Your own trackers, no points", "📚", "#71717a"],
];

export default function Track() {
  return (
    <div>
      <h1 className="mb-5 text-[32px] font-bold leading-tight">Track</h1>
      <div className="stagger overflow-hidden rounded-3xl bg-white/[0.045] ring-1 ring-white/[0.08] backdrop-blur-xl">
        {items.map(([href, name, sub, icon, color], i) => (
          <Link key={href} href={href}
            className={`flex items-center gap-3 px-4 py-3.5 transition active:bg-white/[0.06] ${i ? "border-t border-white/[0.06]" : ""}`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl text-xl" style={{ background: `${color}2e`, boxShadow: `inset 0 0 0 1px ${color}55` }}>{icon}</span>
            <div className="flex-1"><p className="font-semibold">{name}</p><p className="text-[13px] text-zinc-400">{sub}</p></div>
            <span className="text-lg text-zinc-600">›</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
