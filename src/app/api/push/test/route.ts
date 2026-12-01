import { NextResponse } from "next/server";
import { serverSupabase } from "@/lib/supabase/server";
import { adminClient, sendTo, vapidKeys, type Sub } from "@/lib/push/server";

export const dynamic = "force-dynamic";

// "Send me a test" button in Settings: pushes to the signed-in person's own devices.
export async function POST(req: Request) {
  const sb = await serverSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: subs } = await sb.from("push_subscriptions").select("*");
  if (!subs?.length) return NextResponse.json({ error: "Turn on notifications for this phone first" }, { status: 400 });
  const admin = adminClient();
  const sent = await sendTo(admin, subs as Sub[], { title: "Ascend", body: "Notifications work on this phone ✅", url: "/settings", tag: "test" },
    await vapidKeys(admin), process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin);
  return sent ? NextResponse.json({ sent }) : NextResponse.json({ error: "Couldn't reach this phone. Turn notifications off and on again." }, { status: 502 });
}
