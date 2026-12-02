"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { phoneToLoginEmail } from "@/lib/phone";
import { Button, Card, ErrorText, Input, Label } from "@/components/ui";

type Method = "email" | "phone";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [method, setMethod] = useState<Method>("email");
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(params.get("disabled") ? "This account has been disabled." : null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const email = method === "email" ? id.trim() : phoneToLoginEmail(id);
    if (!email) return setError("Enter a valid phone number with country code, e.g. +92 300 1234567");
    if (password.length < 8) return setError("Password must be at least 8 characters");
    setBusy(true);
    const sb = supabase();
    const { error } = mode === "in"
      ? await sb.auth.signInWithPassword({ email, password })
      : await sb.auth.signUp({ email, password });
    setBusy(false);
    if (error) return setError(error.message);
    router.replace("/");
  }

  async function google() {
    const sb = supabase();
    await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4">
      <h1 className="mb-1 text-center text-4xl font-bold">Ascend</h1>
      <p className="mb-8 text-center text-zinc-400">Level up together.</p>
      <Card>
        <div className="mb-4 flex gap-2">
          {(["in", "up"] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)}
              className={`flex-1 rounded-lg py-2 text-sm ${mode === m ? "bg-zinc-700" : "text-zinc-400"}`}>
              {m === "in" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>
        <Button variant="ghost" className="mb-4 w-full" onClick={google}>Continue with Google</Button>
        <div className="mb-3 flex gap-2 text-xs">
          {(["email", "phone"] as const).map((m) => (
            <button key={m} onClick={() => { setMethod(m); setId(""); }}
              className={`rounded-full px-3 py-1 ${method === m ? "bg-indigo-500/30 text-indigo-200" : "bg-white/[0.07] text-zinc-400"}`}>
              {m === "email" ? "Email" : "Phone number"}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <Label>{method === "email" ? "Email" : "Phone number"}</Label>
            <Input value={id} onChange={(e) => setId(e.target.value)}
              type={method === "email" ? "email" : "tel"}
              placeholder={method === "email" ? "you@example.com" : "+92 300 1234567"} required />
          </div>
          <div>
            <Label>Password</Label>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <Button className="w-full" disabled={busy}>{mode === "in" ? "Sign in" : "Create account"}</Button>
          <ErrorText error={error} />
        </form>
        {mode === "up" && <p className="mt-3 text-xs text-zinc-500">You will need your team&apos;s invite code next.</p>}
      </Card>
    </main>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
