import Link from "next/link";

const items = [
  ["/track/prayers", "Prayers", "Log each of the 5 prayers"],
  ["/track/deep-work", "Deep work", "Timer or add time manually"],
  ["/track/sleep", "Sleep", "Bedtime and wake time"],
  ["/track/gym", "Gym", "Check in at your gym"],
  ["/track/diet", "Diet", "Type a food, get calories and macros"],
  ["/track/weight", "Weight", "Private weight log"],
  ["/track/hobbies", "Hobbies", "Your own trackers, no points"],
];

export default function Track() {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">Track</h1>
      <div className="space-y-2">
        {items.map(([href, name, sub]) => (
          <Link key={href} href={href} className="flex items-center justify-between rounded-2xl bg-zinc-900/80 p-4 ring-1 ring-white/5">
            <div><p className="font-semibold">{name}</p><p className="text-sm text-zinc-400">{sub}</p></div>
            <span className="text-zinc-500">›</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
