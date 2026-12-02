import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import webpush from "web-push";

export function adminClient(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Push signing keys. Made once and kept in the database, so there is nothing to set up. */
export async function vapidKeys(admin: SupabaseClient) {
  const read = async () => {
    const { data } = await admin.from("app_config").select("key,value").in("key", ["vapid_public", "vapid_private"]);
    const m = Object.fromEntries((data ?? []).map((r: { key: string; value: string }) => [r.key, r.value]));
    return m.vapid_public && m.vapid_private ? { publicKey: m.vapid_public, privateKey: m.vapid_private } : null;
  };
  const have = await read();
  if (have) return have;
  const k = webpush.generateVAPIDKeys();
  await admin.from("app_config").upsert(
    [{ key: "vapid_public", value: k.publicKey }, { key: "vapid_private", value: k.privateKey }],
    { onConflict: "key", ignoreDuplicates: true },
  );
  return (await read())!;
}

export type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };
export type Payload = { title: string; body: string; url: string; tag?: string };

/** Send to every device of one user. Removes devices that are gone. Returns how many got it. */
export async function sendTo(admin: SupabaseClient, subs: Sub[], payload: Payload, keys: { publicKey: string; privateKey: string }, subject: string) {
  let ok = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { vapidDetails: { subject, publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: 3600 },
      );
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("id", s.id);
    }
  }));
  return ok;
}
