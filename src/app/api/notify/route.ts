import { createClient } from "@supabase/supabase-js";
import * as webpush from "web-push";

/**
 * 상대방에게 푸시 알림을 보낸다.
 * 호출한 사용자의 토큰으로 Supabase에 접속하므로, 같은 PT에 묶인 상대의 구독만 조회된다(push_targets 함수).
 */
export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!url || !anon || !pub || !priv) return Response.json({ sent: 0, reason: "not-configured" });

  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return Response.json({ error: "unauthorized" }, { status: 401 });

  let body: { membershipId?: string; body?: string; url?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  const text = String(body.body ?? "").slice(0, 200);
  const target = typeof body.url === "string" && body.url.startsWith("/") ? body.url : "/";
  if (!body.membershipId || !text) return Response.json({ error: "bad request" }, { status: 400 });

  const sb = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: me } = await sb.auth.getUser(token);
  if (!me.user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const [{ data: targets, error }, { data: profile }] = await Promise.all([
    sb.rpc("push_targets", { mid: body.membershipId }),
    sb.from("profiles").select("name").eq("id", me.user.id).maybeSingle(),
  ]);
  if (error) return Response.json({ error: "forbidden" }, { status: 403 });

  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:ptmate@example.com", pub, priv);
  const payload = JSON.stringify({ title: profile?.name ? `${profile.name}님` : "PT메이트", body: text, url: target });

  const results = await Promise.allSettled(
    (targets as { endpoint: string; p256dh: string; auth: string }[]).map((t) =>
      webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, payload, { TTL: 3600 }),
    ),
  );
  return Response.json({ sent: results.filter((r) => r.status === "fulfilled").length });
}
