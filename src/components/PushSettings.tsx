"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Button, Card } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { PUSH_TYPES, prefOn, type PushType } from "@/lib/push/prefs";
import { currentSubscription, disablePush, enablePush, pushSupported } from "@/lib/push/client";

export function PushSettings() {
  const { user, settings, reload } = useApp();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const prefs = settings.push_prefs ?? {};

  useEffect(() => { currentSubscription().then((s) => setOn(!!s)).catch(() => setOn(false)); }, []);

  async function toggleDevice() {
    setBusy(true); setError(null);
    try {
      if (on) { await disablePush(); setOn(false); }
      else { const e = await enablePush(); if (e) setError(e); else setOn(true); }
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  async function setPref(t: PushType, v: boolean) {
    await supabase().from("settings").update({ push_prefs: { ...prefs, [t]: v } }).eq("user_id", user.id);
    reload();
  }

  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Phone notifications</h2>
      {!pushSupported() ? (
        <p className="text-sm text-zinc-400">This browser can&apos;t receive notifications. On iPhone, add Ascend to your Home Screen and open it from there.</p>
      ) : (
        <Button type="button" variant={on ? "ghost" : "primary"} className="w-full" disabled={busy || on === null} onClick={toggleDevice}>
          {busy ? "…" : on ? "Turn off on this phone" : "Turn on for this phone"}
        </Button>
      )}
      {on && (
        <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={async () => {
          setError(null); setMsg(null);
          const r = await fetch("/api/push/test", { method: "POST" }).then((x) => x.json()).catch(() => ({ error: "No connection" }));
          if (r.error) setError(r.error); else setMsg("Sent. It should appear in a few seconds.");
        }}>Send me a test</Button>
      )}
      {msg && <p className="text-sm text-emerald-300">{msg}</p>}
      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="divide-y divide-white/5">
        {PUSH_TYPES.map(([k, label]) => (
          <label key={k} className="flex items-center justify-between py-2 text-sm">
            <span>{label}</span>
            <input type="checkbox" className="h-5 w-5" checked={prefOn(prefs, k)} onChange={(e) => setPref(k, e.target.checked)} />
          </label>
        ))}
      </div>
    </Card>
  );
}
