"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { PostgrestError } from "@supabase/supabase-js";
import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import type {
  Comment,
  Homework,
  Meal,
  Membership,
  Message,
  Profile,
  PtSession,
  Slot,
  Workout,
} from "@/lib/types";

async function rows<T>(q: PromiseLike<{ data: unknown; error: PostgrestError | null }>) {
  const { data, error } = await q;
  if (error) throw error;
  return data as T;
}

/** DB 함수가 던진 한국어 메시지를 그대로 보여 준다 */
export function errText(e: unknown, fallback = "처리하지 못했어요. 다시 시도해 주세요.") {
  const msg = (e as { message?: string })?.message ?? "";
  return /[가-힣]/.test(msg) ? msg : fallback;
}

export async function rpc(fn: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data;
}

export function useMemberships() {
  return useQuery({
    queryKey: ["memberships"],
    queryFn: () =>
      rows<Membership[]>(supabase.from("memberships").select("*").order("created_at", { ascending: false })),
  });
}

export function useMembership(id: string) {
  return useQuery({
    queryKey: ["membership", id],
    queryFn: () => rows<Membership | null>(supabase.from("memberships").select("*").eq("id", id).maybeSingle()),
  });
}

/** 같은 PT로 묶인 사람의 프로필만 RLS로 보인다 */
export function useProfiles(ids: (string | null | undefined)[]) {
  const list = [...new Set(ids.filter(Boolean) as string[])].sort();
  return useQuery({
    queryKey: ["profiles", list],
    enabled: list.length > 0,
    queryFn: async () => {
      const data = await rows<Profile[]>(supabase.from("profiles").select("id,name,role").in("id", list));
      return Object.fromEntries(data.map((p) => [p.id, p]));
    },
  });
}

export function useSessions(mid: string) {
  return useQuery({
    queryKey: ["sessions", mid],
    queryFn: () =>
      rows<PtSession[]>(
        supabase.from("sessions").select("*").eq("membership_id", mid).order("starts_at", { ascending: true }),
      ),
  });
}

/** 트레이너 홈: PT별 일정 전체 (남은 횟수 계산용) */
export function useAllSessions() {
  return useQuery({
    queryKey: ["allSessions"],
    queryFn: () =>
      rows<Pick<PtSession, "membership_id" | "status" | "starts_at" | "charged">[]>(
        supabase.from("sessions").select("membership_id,status,starts_at,charged"),
      ),
  });
}

export function useSlots(trainerId: string | null | undefined) {
  return useQuery({
    queryKey: ["slots", trainerId],
    enabled: !!trainerId,
    queryFn: () =>
      rows<Slot[]>(
        supabase
          .from("availability_slots")
          .select("*")
          .eq("trainer_id", trainerId!)
          .gte("starts_at", new Date().toISOString())
          .order("starts_at", { ascending: true }),
      ),
  });
}

type UsageSession = Pick<PtSession, "status" | "starts_at" | "charged">;

/**
 * 사용 횟수 = 이미 받은 횟수
 *           + 시작 시간이 지난 확정 일정 (취소 요청 중이던 것도 포함)
 *           + 늦은 취소로 차감된 일정
 */
export function usage(m: Membership, sessions: UsageSession[]) {
  const now = Date.now();
  const past = (s: UsageSession) => new Date(s.starts_at).getTime() < now;
  const done = sessions.filter(
    (s) => (s.status === "confirmed" || s.status === "cancel_requested") && past(s),
  ).length;
  const charged = sessions.filter((s) => s.status === "cancelled" && s.charged).length;
  const booked = sessions.filter(
    (s) => (s.status === "confirmed" || s.status === "cancel_requested") && !past(s),
  ).length;
  const used = m.used_before + done + charged;
  return { total: m.total_sessions, used, remaining: Math.max(m.total_sessions - used, 0), booked, charged };
}

export function useMessages(mid: string, enabled = true) {
  return useQuery({
    queryKey: ["messages", mid],
    enabled,
    queryFn: () =>
      rows<Message[]>(
        supabase
          .from("messages")
          .select("*")
          .eq("membership_id", mid)
          .order("created_at", { ascending: true })
          .limit(500),
      ),
  });
}

export function useComments(mid: string) {
  return useQuery({
    queryKey: ["comments", mid],
    queryFn: () =>
      rows<Comment[]>(
        supabase.from("comments").select("*").eq("membership_id", mid).order("created_at", { ascending: true }),
      ),
  });
}

export function useMeals(mid: string) {
  return useQuery({
    queryKey: ["meals", mid],
    queryFn: async () => {
      const meals = await rows<Meal[]>(
        supabase
          .from("meals")
          .select("*")
          .eq("membership_id", mid)
          .order("eaten_on", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(120),
      );
      // 비공개 버킷이라 서명된 URL을 만든다
      const paths = meals.map((m) => m.photo_path).filter(Boolean) as string[];
      let urls: Record<string, string> = {};
      if (paths.length) {
        const { data } = await supabase.storage.from("meals").createSignedUrls(paths, 60 * 60);
        urls = Object.fromEntries((data ?? []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));
      }
      return { meals, urls };
    },
  });
}

export function useWorkouts(mid: string) {
  return useQuery({
    queryKey: ["workouts", mid],
    queryFn: () =>
      rows<Workout[]>(
        supabase
          .from("workouts")
          .select("*")
          .eq("membership_id", mid)
          .order("done_on", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(200),
      ),
  });
}

export function useHomework(mid: string) {
  return useQuery({
    queryKey: ["homework", mid],
    queryFn: () =>
      rows<Homework[]>(
        supabase.from("homework").select("*").eq("membership_id", mid).order("created_at", { ascending: true }),
      ),
  });
}

const TABLE_KEYS: Record<string, string> = {
  messages: "messages",
  sessions: "sessions",
  meals: "meals",
  workouts: "workouts",
  homework: "homework",
  comments: "comments",
};

/** 한 PT의 테이블 변경을 실시간으로 받아 해당 쿼리를 새로 고친다 */
export function useRealtime(mid: string, trainerId: string | null | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    let ch = supabase.channel(`m-${mid}`);
    for (const [table, key] of Object.entries(TABLE_KEYS)) {
      ch = ch.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `membership_id=eq.${mid}` },
        () => {
          qc.invalidateQueries({ queryKey: [key, mid] });
          if (table === "sessions") qc.invalidateQueries({ queryKey: ["slots"] });
        },
      );
    }
    ch = ch.on("postgres_changes", { event: "UPDATE", schema: "public", table: "memberships", filter: `id=eq.${mid}` }, () =>
      qc.invalidateQueries({ queryKey: ["membership", mid] }),
    );
    if (trainerId) {
      ch = ch.on(
        "postgres_changes",
        { event: "*", schema: "public", table: "availability_slots", filter: `trainer_id=eq.${trainerId}` },
        () => qc.invalidateQueries({ queryKey: ["slots", trainerId] }),
      );
    }
    ch.subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [mid, trainerId, qc]);
}

/** 상대방에게 푸시 알림 (실패해도 앱 동작에는 영향 없음) */
export async function notify(mid: string, body: string, tab?: string) {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch("/api/notify", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ membershipId: mid, body, url: `/m/${mid}${tab ? `?tab=${tab}` : ""}` }),
      keepalive: true,
    });
  } catch {
    // 알림은 부가 기능
  }
}
