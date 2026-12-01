"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { dayDiff, fmtDate, fmtDateTime, fmtTime, localDay } from "@/lib/format";
import { errText, notify, rpc, useSessions, useSlots } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { useNow } from "@/lib/useNow";
import type { Membership, Profile, PtSession, Slot } from "@/lib/types";

type Props = {
  membership: Membership;
  me: Profile;
  isTrainer: boolean;
  solo: boolean;
  names: Record<string, string>;
};

export default function Schedule({ membership: m, me, isTrainer, solo, names }: Props) {
  const mid = m.id;
  const qc = useQueryClient();
  const { data = [] } = useSessions(mid);
  const slots = useSlots(m.trainer_id);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [showPast, setShowPast] = useState(false);

  const now = useNow();
  const future = (s: PtSession) => new Date(s.starts_at).getTime() > now;
  const proposals = data.filter((s) => s.status === "proposed" && future(s));
  const cancelReqs = data.filter((s) => s.status === "cancel_requested" && future(s));
  const upcoming = data.filter((s) => s.status === "confirmed" && future(s));
  const past = data
    .filter(
      (s) =>
        ((s.status === "confirmed" || s.status === "cancel_requested") && !future(s)) ||
        (s.status === "cancelled" && s.charged),
    )
    .reverse();

  const run = async (id: string, fn: () => Promise<unknown>, push?: string) => {
    setBusyId(id);
    setErr("");
    try {
      await fn();
      if (push && !solo) notify(mid, push, "schedule");
    } catch (e) {
      setErr(errText(e));
    }
    setBusyId(null);
    qc.invalidateQueries({ queryKey: ["sessions", mid] });
    qc.invalidateQueries({ queryKey: ["slots"] });
  };

  const who = (id: string | null) => (id === me.id ? "내가" : `${names[id ?? ""] ?? "상대"}님이`);

  return (
    <div className="space-y-8 pt-3">
      {err && <p className="rounded-lg border border-ink px-3 py-2 text-sm">{err}</p>}

      {(proposals.length > 0 || cancelReqs.length > 0) && (
        <section>
          <h2 className="mb-3 text-lg font-bold">확인이 필요해요</h2>
          <ul className="space-y-2">
            {proposals.map((s) => {
              const mine = s.proposed_by === me.id;
              return (
                <li key={s.id} className="card border-l-4 border-l-ink p-4">
                  <p className="text-xs font-semibold text-mute">{mine ? "보낸 제안" : "받은 제안"}</p>
                  <p className="mt-0.5 font-semibold">{fmtDateTime(s.starts_at)}</p>
                  <p className="text-sm text-mute">
                    {who(s.proposed_by)} 제안 · {s.duration_min}분{s.note ? ` · ${s.note}` : ""}
                  </p>
                  <div className="mt-3 flex gap-2">
                    {mine ? (
                      <button
                        disabled={busyId === s.id}
                        onClick={() => run(s.id, () => rpc("withdraw_session", { sid: s.id }))}
                        className="btn h-10 min-h-0 text-sm"
                      >
                        제안 철회
                      </button>
                    ) : (
                      <>
                        <button
                          disabled={busyId === s.id}
                          onClick={() =>
                            run(s.id, () => rpc("respond_session", { sid: s.id, accept: true }), `${fmtDateTime(s.starts_at)} PT 확정`)
                          }
                          className="btn-pri h-10 min-h-0 flex-1 text-sm"
                        >
                          수락
                        </button>
                        <button
                          disabled={busyId === s.id}
                          onClick={() =>
                            run(s.id, () => rpc("respond_session", { sid: s.id, accept: false }), `${fmtDateTime(s.starts_at)} 제안 거절`)
                          }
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
            {cancelReqs.map((s) => {
              const mine = s.cancel_requested_by === me.id;
              const willCharge = s.late_cancel && m.late_cancel_charge && s.cancel_requested_by === m.member_id;
              return (
                <li key={s.id} className="card border-l-4 border-l-ink p-4">
                  <p className="text-xs font-semibold text-mute">{mine ? "보낸 취소 요청" : "받은 취소 요청"}</p>
                  <p className="mt-0.5 font-semibold">{fmtDateTime(s.starts_at)}</p>
                  <p className="text-sm text-mute">
                    {who(s.cancel_requested_by)} 취소 요청{s.cancel_reason ? ` · ${s.cancel_reason}` : ""}
                  </p>
                  {willCharge && (
                    <p className="mt-1 text-sm font-semibold">
                      {m.late_cancel_hours}시간 이내 취소라 승인되면 1회 차감돼요.
                    </p>
                  )}
                  <div className="mt-3 flex gap-2">
                    {mine ? (
                      <button
                        disabled={busyId === s.id}
                        onClick={() => run(s.id, () => rpc("withdraw_session", { sid: s.id }), `${fmtDateTime(s.starts_at)} 취소 요청 철회`)}
                        className="btn h-10 min-h-0 text-sm"
                      >
                        요청 철회
                      </button>
                    ) : (
                      <>
                        <button
                          disabled={busyId === s.id}
                          onClick={() =>
                            run(s.id, () => rpc("resolve_cancel", { sid: s.id, approve: true }), `${fmtDateTime(s.starts_at)} 취소 승인`)
                          }
                          className="btn-pri h-10 min-h-0 flex-1 text-sm"
                        >
                          취소 승인
                        </button>
                        <button
                          disabled={busyId === s.id}
                          onClick={() =>
                            run(s.id, () => rpc("resolve_cancel", { sid: s.id, approve: false }), `${fmtDateTime(s.starts_at)} 일정 유지`)
                          }
                          className="btn h-10 min-h-0 flex-1 text-sm"
                        >
                          일정 유지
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
            확정된 일정이 없어요.
          </div>
        ) : (
          <ul className="space-y-2">
            {upcoming.map((s) => (
              <UpcomingItem
                key={s.id}
                s={s}
                m={m}
                isMember={!isTrainer}
                solo={solo}
                busy={busyId === s.id}
                onCancel={(reason) =>
                  run(
                    s.id,
                    () => rpc("request_cancel", { sid: s.id, reason }),
                    `${fmtDateTime(s.starts_at)} 취소 요청${reason ? ` · ${reason}` : ""}`,
                  )
                }
              />
            ))}
          </ul>
        )}
      </section>

      {!isTrainer && m.trainer_id && (
        <OpenSlots
          slots={(slots.data ?? []).filter((x) => !x.session_id)}
          busyId={busyId}
          onBook={(sl) =>
            run(sl.id, () => rpc("book_slot", { slot: sl.id, mid }), `${fmtDateTime(sl.starts_at)} 예약했어요`)
          }
        />
      )}

      {isTrainer && <ManageSlots trainerId={me.id} slots={slots.data ?? []} />}

      <ProposeForm mid={mid} solo={solo} onDone={(text) => !solo && notify(mid, text, "schedule")} />

      {past.length > 0 && (
        <section>
          <button onClick={() => setShowPast((v) => !v)} className="text-sm font-semibold text-mute">
            지난 PT {past.length}회 {showPast ? "접기" : "보기"}
          </button>
          {showPast && (
            <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-white text-sm">
              {past.map((s, i) => (
                <li key={s.id} className="flex justify-between gap-3 px-4 py-3">
                  <span>
                    {fmtDateTime(s.starts_at)}
                    {s.status === "cancelled" && <span className="ml-1.5 text-mute">늦은 취소</span>}
                  </span>
                  <span className="tabular text-mute">{m.used_before + past.length - i}회차</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function UpcomingItem({
  s,
  m,
  isMember,
  solo,
  busy,
  onCancel,
}: {
  s: PtSession;
  m: Membership;
  isMember: boolean;
  solo: boolean;
  busy: boolean;
  onCancel: (reason: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const dd = dayDiff(s.starts_at);
  const now = useNow();
  const hoursLeft = (new Date(s.starts_at).getTime() - now) / 3_600_000;
  const lateWarn = !solo && isMember && m.late_cancel_charge && hoursLeft < m.late_cancel_hours;

  return (
    <li className="card p-4">
      <div className="flex items-start gap-3">
        <div className="tabular w-14 shrink-0 rounded-lg bg-paper py-2 text-center">
          <p className="text-xs text-mute">{dd === 0 ? "오늘" : `D-${dd}`}</p>
          <p className="font-bold">{fmtTime(s.starts_at)}</p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{fmtDate(s.starts_at)}</p>
          <p className="text-sm text-mute">
            {s.duration_min}분{s.note ? ` · ${s.note}` : ""}
          </p>
        </div>
        <button onClick={() => setOpen((v) => !v)} className="py-1 text-sm text-mute">
          취소
        </button>
      </div>
      {open && (
        <div className="mt-3 space-y-2 rounded-xl bg-paper p-3 text-sm">
          {solo ? (
            <p>이 일정을 취소할까요?</p>
          ) : (
            <>
              <p>상대가 승인하면 취소돼요.</p>
              {lateWarn && (
                <p className="font-semibold">
                  시작 {m.late_cancel_hours}시간 이내라 승인되면 1회 차감돼요.
                </p>
              )}
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="사유 (선택)"
                className="input h-10 py-0 text-sm"
              />
            </>
          )}
          <div className="flex gap-2">
            <button
              disabled={busy}
              onClick={() => onCancel(reason.trim())}
              className="h-10 flex-1 rounded-lg bg-ink font-semibold text-white disabled:opacity-40"
            >
              {solo ? "일정 취소" : "취소 요청 보내기"}
            </button>
            <button onClick={() => setOpen(false)} className="h-10 flex-1 rounded-lg border border-line bg-white">
              그대로 두기
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

function groupByDay<T extends { starts_at: string }>(list: T[]) {
  const map = new Map<string, T[]>();
  list.forEach((x) => {
    const k = localDay(new Date(x.starts_at));
    map.set(k, [...(map.get(k) ?? []), x]);
  });
  return [...map.entries()];
}

function OpenSlots({ slots, busyId, onBook }: { slots: Slot[]; busyId: string | null; onBook: (s: Slot) => void }) {
  const [pick, setPick] = useState<Slot | null>(null);
  return (
    <section>
      <h2 className="mb-1 text-lg font-bold">트레이너 가능 시간</h2>
      <p className="mb-3 text-sm text-mute">고르면 바로 확정돼요.</p>
      {slots.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-5 text-sm text-mute">
          트레이너가 열어 둔 시간이 아직 없어요. 아래에서 원하는 시간을 제안할 수 있어요.
        </div>
      ) : (
        <div className="space-y-3">
          {groupByDay(slots).map(([day, list]) => (
            <div key={day}>
              <p className="mb-1.5 text-sm font-semibold">{fmtDate(list[0].starts_at)}</p>
              <div className="flex flex-wrap gap-2">
                {list.map((sl) => (
                  <button
                    key={sl.id}
                    onClick={() => setPick(pick?.id === sl.id ? null : sl)}
                    className={`tabular h-10 rounded-lg border px-3.5 text-sm font-semibold ${
                      pick?.id === sl.id ? "border-ink bg-ink text-white" : "border-line bg-white"
                    }`}
                  >
                    {fmtTime(sl.starts_at)}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {pick && (
            <button disabled={busyId === pick.id} onClick={() => onBook(pick)} className="btn-pri w-full">
              {fmtDateTime(pick.starts_at)} 예약하기
            </button>
          )}
        </div>
      )}
    </section>
  );
}

const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 06~22시

function ManageSlots({ trainerId, slots }: { trainerId: string; slots: Slot[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(localDay());
  const [hours, setHours] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const taken = new Set(slots.filter((s) => localDay(new Date(s.starts_at)) === day).map((s) => new Date(s.starts_at).getHours()));
  const nowH = new Date().getHours();

  const save = async () => {
    setBusy(true);
    setErr("");
    const [y, mo, d] = day.split("-").map(Number);
    const { error } = await supabase.from("availability_slots").insert(
      hours.map((h) => ({ trainer_id: trainerId, starts_at: new Date(y, mo - 1, d, h).toISOString() })),
    );
    setBusy(false);
    if (error) return setErr(errText(error, "저장하지 못했어요. 이미 열린 시간이 있는지 확인해 주세요."));
    setHours([]);
    qc.invalidateQueries({ queryKey: ["slots", trainerId] });
  };

  const remove = async (id: string) => {
    await supabase.from("availability_slots").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["slots", trainerId] });
  };

  return (
    <section>
      <div className="mb-1 flex items-baseline justify-between">
        <h2 className="text-lg font-bold">내 가능 시간</h2>
        <button onClick={() => setOpen((v) => !v)} className="text-sm font-semibold text-accent">
          {open ? "닫기" : "+ 시간 열기"}
        </button>
      </div>
      <p className="mb-3 text-sm text-mute">연결된 모든 회원에게 보이고, 회원이 고르면 바로 확정돼요.</p>

      {open && (
        <div className="card mb-3 space-y-3 p-4">
          <input type="date" value={day} min={localDay()} onChange={(e) => { setDay(e.target.value); setHours([]); }} className="input" />
          <div className="grid grid-cols-5 gap-1.5">
            {HOURS.map((h) => {
              const disabled = taken.has(h) || (day === localDay() && h <= nowH);
              const on = hours.includes(h);
              return (
                <button
                  key={h}
                  disabled={disabled}
                  onClick={() => setHours((xs) => (on ? xs.filter((x) => x !== h) : [...xs, h].sort((a, b) => a - b)))}
                  className={`tabular h-10 rounded-lg text-sm font-semibold disabled:opacity-30 ${
                    on ? "bg-accent text-white" : "bg-paper"
                  }`}
                >
                  {String(h).padStart(2, "0")}:00
                </button>
              );
            })}
          </div>
          <button onClick={save} disabled={busy || hours.length === 0} className="btn-pri w-full">
            {hours.length ? `${hours.length}개 시간 열기` : "시간을 골라 주세요"}
          </button>
          {err && <p className="text-sm text-red-600">{err}</p>}
        </div>
      )}

      {slots.length > 0 && (
        <div className="space-y-2">
          {groupByDay(slots).map(([d, list]) => (
            <div key={d} className="card px-4 py-3">
              <p className="mb-1.5 text-sm font-semibold">{fmtDate(list[0].starts_at)}</p>
              <div className="flex flex-wrap gap-1.5">
                {list.map((sl) =>
                  sl.session_id ? (
                    <span key={sl.id} className="tabular rounded-lg bg-ink px-2.5 py-1.5 text-sm text-white">
                      {fmtTime(sl.starts_at)} 예약됨
                    </span>
                  ) : (
                    <button
                      key={sl.id}
                      onClick={() => remove(sl.id)}
                      className="tabular rounded-lg bg-paper px-2.5 py-1.5 text-sm"
                      aria-label={`${fmtTime(sl.starts_at)} 가능 시간 닫기`}
                    >
                      {fmtTime(sl.starts_at)} ×
                    </button>
                  ),
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function ProposeForm({ mid, solo, onDone }: { mid: string; solo: boolean; onDone: (text: string) => void }) {
  const qc = useQueryClient();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("19:00");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const starts = new Date(`${date}T${time}`);
    if (starts.getTime() < Date.now()) return setErr("지난 시간은 고를 수 없어요.");
    setBusy(true);
    setErr("");
    try {
      await rpc("propose_session", { mid, at: starts.toISOString(), note: note.trim() || null });
      onDone(`${fmtDateTime(starts)} PT 어떠세요?${note.trim() ? ` (${note.trim()})` : ""}`);
      setDate("");
      setNote("");
    } catch (e) {
      setErr(errText(e));
    }
    setBusy(false);
    qc.invalidateQueries({ queryKey: ["sessions", mid] });
  };

  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <h2 className="font-bold">{solo ? "일정 추가" : "다른 시간 제안하기"}</h2>
      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2">
        <input type="date" required min={localDay()} value={date} onChange={(e) => setDate(e.target.value)} className="input" aria-label="날짜" />
        <input type="time" required step={600} value={time} onChange={(e) => setTime(e.target.value)} className="input" aria-label="시간" />
      </div>
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="메모 (선택) 예: 하체 위주로" className="input" />
      <button disabled={busy || !date} className="btn-pri w-full">
        {solo ? "추가" : "제안 보내기"}
      </button>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </form>
  );
}
