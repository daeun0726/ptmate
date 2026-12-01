"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import type { Meal, MealComment, Membership, Message, Profile, PtSession } from "@/lib/types";

export function useMemberships() {
  return useQuery({
    queryKey: ["memberships"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("memberships")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Membership[];
    },
  });
}

export function useMembership(id: string) {
  return useQuery({
    queryKey: ["membership", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("memberships").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data as Membership | null;
    },
  });
}

/** 연결된 상대방 프로필 (RLS로 같은 PT 등록에 묶인 사람만 보인다) */
export function useProfiles(ids: (string | null | undefined)[]) {
  const list = [...new Set(ids.filter(Boolean) as string[])].sort();
  return useQuery({
    queryKey: ["profiles", list],
    enabled: list.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id,name,role").in("id", list);
      if (error) throw error;
      return Object.fromEntries((data as Profile[]).map((p) => [p.id, p]));
    },
  });
}

export function useSessions(mid: string) {
  return useQuery({
    queryKey: ["sessions", mid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sessions")
        .select("*")
        .eq("membership_id", mid)
        .order("starts_at", { ascending: true });
      if (error) throw error;
      return data as PtSession[];
    },
  });
}

/** 트레이너 홈에서 회원별 남은 횟수 계산용 */
export function useUsedCounts() {
  return useQuery({
    queryKey: ["usedCounts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sessions")
        .select("membership_id")
        .eq("status", "confirmed")
        .lt("starts_at", new Date().toISOString());
      if (error) throw error;
      const counts: Record<string, number> = {};
      (data as { membership_id: string }[]).forEach(
        (r) => (counts[r.membership_id] = (counts[r.membership_id] ?? 0) + 1),
      );
      return counts;
    },
  });
}

export function usage(m: Membership, sessions: PtSession[] | number) {
  const done =
    typeof sessions === "number"
      ? sessions
      : sessions.filter((s) => s.status === "confirmed" && new Date(s.starts_at) < new Date()).length;
  const used = m.used_before + done;
  const booked =
    typeof sessions === "number"
      ? 0
      : sessions.filter((s) => s.status === "confirmed" && new Date(s.starts_at) >= new Date()).length;
  return { total: m.total_sessions, used, remaining: Math.max(m.total_sessions - used, 0), booked };
}

export function useMessages(mid: string) {
  return useQuery({
    queryKey: ["messages", mid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("membership_id", mid)
        .order("created_at", { ascending: true })
        .limit(500);
      if (error) throw error;
      return data as Message[];
    },
  });
}

export function useMeals(mid: string) {
  return useQuery({
    queryKey: ["meals", mid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("meals")
        .select("*")
        .eq("membership_id", mid)
        .order("eaten_on", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(120);
      if (error) throw error;
      const meals = data as Meal[];
      // 사진은 비공개 버킷이라 서명된 URL을 만든다
      const paths = meals.map((m) => m.photo_path).filter(Boolean) as string[];
      let urls: Record<string, string> = {};
      if (paths.length) {
        const { data: signed } = await supabase.storage.from("meals").createSignedUrls(paths, 60 * 60);
        urls = Object.fromEntries((signed ?? []).map((s) => [s.path, s.signedUrl]));
      }
      const ids = meals.map((m) => m.id);
      let comments: MealComment[] = [];
      if (ids.length) {
        const { data: c } = await supabase
          .from("meal_comments")
          .select("*")
          .in("meal_id", ids)
          .order("created_at", { ascending: true });
        comments = (c ?? []) as MealComment[];
      }
      return { meals, urls, comments };
    },
  });
}

/** 한 PT 등록의 모든 테이블 변경을 실시간으로 받아 쿼리를 새로 고친다 */
export function useRealtime(mid: string) {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase
      .channel(`m-${mid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `membership_id=eq.${mid}` }, () =>
        qc.invalidateQueries({ queryKey: ["messages", mid] }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "sessions", filter: `membership_id=eq.${mid}` }, () =>
        qc.invalidateQueries({ queryKey: ["sessions", mid] }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "meals", filter: `membership_id=eq.${mid}` }, () =>
        qc.invalidateQueries({ queryKey: ["meals", mid] }),
      )
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "meal_comments" }, () =>
        qc.invalidateQueries({ queryKey: ["meals", mid] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [mid, qc]);
}

export async function postSystem(mid: string, uid: string, body: string) {
  await supabase.from("messages").insert({ membership_id: mid, sender_id: uid, body, kind: "system" });
}
