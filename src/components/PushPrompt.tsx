"use client";

import { useEffect, useState } from "react";
import { Button, Card } from "@/components/ui";
import { currentSubscription, enablePush, pushSupported } from "@/lib/push/client";

/** A one-time nudge on Today to turn on phone notifications. */
export function PushPrompt() {
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let hidden = false;
    try { hidden = localStorage.getItem("push-prompt-hidden") === "1"; } catch {}
    if (hidden || !pushSupported() || Notification.permission === "denied") return;
    currentSubscription().then((s) => setShow(!s)).catch(() => {});
  }, []);
  if (!show) return null;
  const hide = () => { try { localStorage.setItem("push-prompt-hidden", "1"); } catch {} setShow(false); };
  return (
    <Card className="space-y-2">
      <p className="font-semibold">Turn on reminders?</p>
      <p className="text-sm text-zinc-400">Prayer times, gym time, wind-down and streaks at risk, straight to your phone. You choose which ones in Settings.</p>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={async () => { const e = await enablePush(); if (e) setError(e); else setShow(false); }}>Turn on</Button>
        <Button variant="ghost" onClick={hide}>Not now</Button>
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </Card>
  );
}
