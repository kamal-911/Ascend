import { NextResponse } from "next/server";
import { adminClient, vapidKeys } from "@/lib/push/server";

export const dynamic = "force-dynamic";

// The public half of the push key, needed by phones to subscribe.
export async function GET() {
  const { publicKey } = await vapidKeys(adminClient());
  return NextResponse.json({ publicKey });
}
