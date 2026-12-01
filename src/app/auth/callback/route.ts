import { NextResponse } from "next/server";
import { serverSupabase } from "@/lib/supabase/server";

// Google sign-in returns here with a one-time code.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  if (code) {
    const sb = await serverSupabase();
    await sb.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(`${origin}/`);
}
