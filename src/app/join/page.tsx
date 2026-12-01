"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { Button, Card, ErrorText, Input, Label } from "@/components/ui";

function JoinForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [code, setCode] = useState(params.get("code") ?? "");
  const [teamName, setTeamName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Remember an invite code across the sign-in redirect.
    const c = params.get("code");
    if (c) localStorage.setItem("ascend_invite", c);
    else setCode(localStorage.getItem("ascend_invite") ?? "");
    supabase().auth.getUser().then(({ data }: { data: { user: unknown } }) => {
      if (!data.user) router.replace("/login");
    });
  }, [params, router]);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase().rpc("join_team", { p_code: code });
    setBusy(false);
    if (error) return setError(error.message);
    localStorage.removeItem("ascend_invite");
    router.replace("/onboarding");
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase().rpc("create_team", { p_name: teamName });
    setBusy(false);
    if (error) return setError(error.message);
    router.replace("/onboarding");
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4">
      <h1 className="text-3xl font-bold">Join your team</h1>
      <Card>
        <form onSubmit={join} className="space-y-3">
          <Label>Invite code</Label>
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. 3f9a1c2b7d4e" required />
          <Button className="w-full" disabled={busy}>Join</Button>
        </form>
      </Card>
      <details className="text-sm text-zinc-400">
        <summary className="cursor-pointer">Setting up a brand-new team?</summary>
        <Card className="mt-2">
          <form onSubmit={create} className="space-y-3">
            <Label>Team name</Label>
            <Input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="CGL" required />
            <Button variant="ghost" className="w-full" disabled={busy}>Create team</Button>
            <p className="text-xs text-zinc-500">Only the platform owner can create teams.</p>
          </form>
        </Card>
      </details>
      <ErrorText error={error} />
      <button className="text-xs text-zinc-500" onClick={async () => { await supabase().auth.signOut(); router.replace("/login"); }}>
        Sign out
      </button>
    </main>
  );
}

export default function JoinPage() {
  return <Suspense><JoinForm /></Suspense>;
}
