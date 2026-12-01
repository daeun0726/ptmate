"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { dayDiff, fmtDate, fmtDateTime, fmtTime } from "@/lib/format";
import { postSystem, useSessions } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import type { Membership, Profile, PtSession, SessionStatus } from "@/lib/types";

type Props = { membership: Membership; me: Profile; isTrainer: boolean; names: Record<string, string> };

export default function Schedule({ membership, me, names }: Props) {
  const mid = membership.id;
  const qc = useQueryClient();
  const { data = [] } = useSessions(mid);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);

  const now = new Date();
  const pending = data.filter((s) => s.status === "proposed" && new Date(s.starts_at) > now);
  const upcoming = data.filter((s) => s.status === "confirmed" && new Date(s.starts_at) >= now);
  const past = data
    .filter((s) => s.status === "confirmed" && new Date(s.starts_at) < now)
    .reverse();

  const setStatus = async (s: PtSession, status: SessionStatus, msg: string) => {
    setBusyId(s.id);
    const { error } = await supabase
      .from("sessions")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", s.id);
    if (!error) await postSystem(mid, me.id, msg);
    setBusyId(null);
    setCancelId(null);
    qc.invalidateQueries({ queryKey: ["sessions", mid] });
  };

  const withdraw = async (s: PtSession) => {
    setBusyId(s.id);
    await supabase.from("sessions").delete().eq("id", s.id);
    await postSystem(mid, me.id, `${fmtDateTime(s.starts_at)} 제안을 취소했어요`);
    setBusyId(null);
    qc.invalidateQueries({ queryKey: ["sessions", mid] });
  };

  return (
    <div className="space-y-8 pt-3">
      {pending.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">확인이 필요한 일정</h2>
          <ul className="space-y-2">
            {pending.map((s) => {
              const mine = s.proposed_by === me.id;
              return (
                <li key={s.id} className="card p-4">
                  <p className="font-semibold">{fmtDateTime(s.starts_at)}</p>
                  <p className="text-sm text-mute">
                    {mine ? "내가 제안 · 상대 확인 대기 중" : `${names[s.proposed_by] ?? "상대"}님이 제안`}
                    {s.note ? ` · ${s.note}` : ""}
                  </p>
                  <div className="mt-3 flex gap-2">
                    {mine ? (
                      <button disabled={busyId === s.id} onClick={() => withdraw(s)} className="btn h-10 min-h-0 text-sm">
                        제안 취소
                      </button>
                    ) : (
                      <>
                        <button
                          disabled={busyId === s.id}
                          onClick={() => setStatus(s, "confirmed", `${fmtDateTime(s.starts_at)} PT 확정 ✅`)}
                          className="btn-pri h-10 min-h-0 flex-1 text-sm"
                        >
                          수락
                        </button>
                        <button
                          disabled={busyId === s.id}
                          onClick={() => setStatus(s, "declined", `${fmtDateTime(s.starts_at)} 제안을 거절했어요`)}
                          className="btn h-10 min-h-0 flex-1 text-sm"
                        >
                          거절
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-bold">예정된 PT</h2>
        {upcoming.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line p-5 text-sm text-mute">
            확정된 일정이 없어요. 아래에서 시간을 제안해 보세요.
          </div>
        ) : (
          <ul className="space-y-2">
            {upcoming.map((s) => {
              const dd = dayDiff(s.starts_at);
              return (
                <li key={s.id} className="card p-4">
                  <div className="flex items-start gap-3">
                    <div className="tabular w-14 shrink-0 rounded-xl bg-accent-soft py-2 text-center">
                      <p className="text-xs text-accent">{dd === 0 ? "오늘" : `D-${dd}`}</p>
                      <p className="font-bold">{fmtTime(s.starts_at)}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{fmtDate(s.starts_at)}</p>
                      <p className="text-sm text-mute">
                        {s.duration_min}분{s.note ? ` · ${s.note}` : ""}
                      </p>
                    </div>
                    <button onClick={() => setCancelId(cancelId === s.id ? null : s.id)} className="py-1 text-sm text-mute">
                      취소
                    </button>
                  </div>
                  {cancelId === s.id && (
                    <div className="mt-3 rounded-xl bg-paper p-3 text-sm">
                      <p>이 일정을 취소할까요? 대화방에 취소 알림이 남아요.</p>
                      <div className="mt-2 flex gap-2">
                        <button
                          disabled={busyId === s.id}
                          onClick={() => setStatus(s, "cancelled", `${fmtDateTime(s.starts_at)} PT를 취소했어요`)}
                          className="h-9 flex-1 rounded-lg bg-red-600 font-semibold text-white"
                        >
                          일정 취소
                        </button>
                        <button onClick={() => setCancelId(null)} className="h-9 flex-1 rounded-lg border border-line bg-white">
                          그대로 두기
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ProposeForm mid={mid} me={me} />

      {past.length > 0 && (
        <section>
          <button onClick={() => setShowPast((v) => !v)} className="text-sm font-semibold text-mute">
            지난 PT {past.length}회 {showPast ? "접기" : "보기"}
          </button>
          {showPast && (
            <ul className="mt-2 divide-y divide-line rounded-2xl bg-white text-sm">
              {past.map((s, i) => (
                <li key={s.id} className="flex justify-between px-4 py-3">
                  <span>{fmtDateTime(s.starts_at)}</span>
                  <span className="tabular text-mute">{membership.used_before + past.length - i}회차</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function ProposeForm({ mid, me }: { mid: string; me: Profile }) {
  const qc = useQueryClient();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("19:00");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const starts = new Date(`${date}T${time}`);
    if (starts < new Date()) return setErr("지난 시간은 제안할 수 없어요.");
    setBusy(true);
    setErr("");
    const { error } = await supabase.from("sessions").insert({
      membership_id: mid,
      starts_at: starts.toISOString(),
      proposed_by: me.id,
      note: note.trim() || null,
    });
    if (error) {
      setBusy(false);
      return setErr("제안하지 못했어요.");
    }
    await postSystem(mid, me.id, `${fmtDateTime(starts)} PT 어떠세요?${note.trim() ? ` (${note.trim()})` : ""}`);
    setBusy(false);
    setDate("");
    setNote("");
    qc.invalidateQueries({ queryKey: ["sessions", mid] });
  };

  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <h2 className="font-bold">시간 제안하기</h2>
      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2">
        <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="input" />
        <input type="time" required step={600} value={time} onChange={(e) => setTime(e.target.value)} className="input" />
      </div>
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="메모 (선택) 예: 하체 위주로" className="input" />
      <button disabled={busy || !date} className="btn-pri w-full">
        제안 보내기
      </button>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </form>
  );
}
