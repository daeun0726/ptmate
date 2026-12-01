"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import Comments from "@/components/Comments";
import { dayToDate, fmtDate, fmtSets, localDay } from "@/lib/format";
import { errText, notify, useComments, useHomework, useMembership, useWorkouts } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import type { ExerciseEntry, Profile, Workout } from "@/lib/types";

type Props = { mid: string; me: Profile; isTrainer: boolean; names: Record<string, string> };

export default function Workouts({ mid, me, isTrainer, names }: Props) {
  const { data: workouts = [] } = useWorkouts(mid);
  const { data: comments = [] } = useComments(mid);
  const m = useMembership(mid);
  const hasPartner = !!(isTrainer ? m.data?.member_id : m.data?.trainer_id);
  const [editing, setEditing] = useState<Workout | "new" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="space-y-8 pt-3">
      <HomeworkList mid={mid} me={me} isTrainer={isTrainer} hasPartner={hasPartner} />

      {editing ? (
        <WorkoutForm
          key={editing === "new" ? "new" : editing.id}
          mid={mid}
          me={me}
          initial={editing === "new" ? null : editing}
          history={workouts}
          onDone={() => setEditing(null)}
        />
      ) : (
        <button onClick={() => setEditing("new")} className="btn-pri w-full">
          + 운동 기록하기
        </button>
      )}

      <Progress workouts={workouts} />

      <section>
        <h2 className="mb-3 text-lg font-bold">운동 기록</h2>
        {workouts.length === 0 ? (
          <p className="py-6 text-center text-sm text-mute">
            {isTrainer ? "회원이 운동을 기록하면 여기에 보여요." : "PT나 개인 운동을 기록하면 지난번 무게를 보면서 할 수 있어요."}
          </p>
        ) : (
          <ul className="space-y-2">
            {workouts.map((w) => {
              const open = openId === w.id;
              const cs = comments.filter((c) => c.target_type === "workout" && c.target_id === w.id);
              return (
                <li key={w.id} className="card overflow-hidden">
                  <button onClick={() => setOpenId(open ? null : w.id)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-bold ${w.kind === "pt" ? "bg-ink text-white" : "bg-paper"}`}
                    >
                      {w.kind === "pt" ? "PT" : "개인"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{fmtDate(dayToDate(w.done_on))}</p>
                      <p className="truncate text-sm text-mute">
                        {w.exercises.map((e) => e.name).join(", ") || "메모만 있음"}
                      </p>
                    </div>
                    {cs.length > 0 && <span className="text-xs text-mute">코멘트 {cs.length}</span>}
                  </button>
                  {open && (
                    <div className="space-y-3 border-t border-line px-4 py-3 text-sm">
                      {w.exercises.map((e, i) => (
                        <div key={i} className="flex justify-between gap-3">
                          <b>{e.name}</b>
                          <span className="tabular text-right text-mute">{fmtSets(e.sets)}</span>
                        </div>
                      ))}
                      {w.memo && <p className="whitespace-pre-wrap text-ink/80">{w.memo}</p>}
                      {w.author_id === me.id && (
                        <div className="flex gap-4">
                          <button onClick={() => setEditing(w)} className="font-semibold text-accent">
                            수정
                          </button>
                          <DeleteButton id={w.id} mid={mid} />
                        </div>
                      )}
                      {hasPartner && (
                        <Comments
                          mid={mid}
                          type="workout"
                          targetId={w.id}
                          comments={cs}
                          me={me}
                          names={names}
                          placeholder={isTrainer ? "피드백 남기기" : "답글"}
                          canNotify
                        />
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function DeleteButton({ id, mid }: { id: string; mid: string }) {
  const qc = useQueryClient();
  const [ask, setAsk] = useState(false);
  if (!ask)
    return (
      <button onClick={() => setAsk(true)} className="text-mute">
        삭제
      </button>
    );
  return (
    <span className="flex gap-3">
      <button
        onClick={async () => {
          await supabase.from("workouts").delete().eq("id", id);
          qc.invalidateQueries({ queryKey: ["workouts", mid] });
        }}
        className="font-semibold text-red-600"
      >
        정말 삭제
      </button>
      <button onClick={() => setAsk(false)} className="text-mute">
        아니요
      </button>
    </span>
  );
}

/* ---------------- 숙제 ---------------- */

function HomeworkList({ mid, me, isTrainer, hasPartner }: { mid: string; me: Profile; isTrainer: boolean; hasPartner: boolean }) {
  const qc = useQueryClient();
  const { data = [] } = useHomework(mid);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [adding, setAdding] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["homework", mid] });
  const done = data.filter((h) => h.done).length;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const { error } = await supabase
      .from("homework")
      .insert({ membership_id: mid, created_by: me.id, name: name.trim(), target: target.trim() });
    if (!error) {
      if (hasPartner) notify(mid, `숙제 추가: ${name.trim()}${target.trim() ? ` (${target.trim()})` : ""}`, "workout");
      setName("");
      setTarget("");
    }
    refresh();
  };

  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-lg font-bold">
          숙제 루틴 {data.length > 0 && <span className="tabular text-sm font-normal text-mute">{done}/{data.length}</span>}
        </h2>
        <div className="flex gap-3 text-sm font-semibold">
          {done > 0 && (
            <button
              onClick={async () => {
                await supabase.from("homework").delete().eq("membership_id", mid).eq("done", true);
                refresh();
              }}
              className="text-mute"
            >
              완료 항목 정리
            </button>
          )}
          <button onClick={() => setAdding((v) => !v)} className="text-accent">
            {adding ? "닫기" : "+ 추가"}
          </button>
        </div>
      </div>
      {adding && (
        <form onSubmit={add} className="card mb-2 space-y-2 p-3">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="종목 (예: 힙힌지)" className="input" />
          <input value={target} onChange={(e) => setTarget(e.target.value)} maxLength={100} placeholder="목표 (예: 3세트 × 15회)" className="input" />
          <button disabled={!name.trim()} className="btn-pri w-full">
            숙제 추가
          </button>
        </form>
      )}
      {data.length === 0 ? (
        !adding && (
          <div className="rounded-2xl border border-dashed border-line p-5 text-sm text-mute">
            {isTrainer ? "다음 개인 운동 때 할 숙제를 내 주세요." : "트레이너가 내 준 숙제나 혼자 할 루틴을 적어 두세요."}
          </div>
        )
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
          {data.map((h) => (
            <li key={h.id} className="flex items-center gap-3 px-4 py-3">
              <input
                type="checkbox"
                checked={h.done}
                onChange={async (e) => {
                  await supabase.from("homework").update({ done: e.target.checked }).eq("id", h.id);
                  refresh();
                }}
                className="size-5 shrink-0 accent-[var(--color-accent)]"
                aria-label={`${h.name} 완료`}
              />
              <div className={`min-w-0 flex-1 ${h.done ? "text-mute line-through" : ""}`}>
                <p className="font-medium">{h.name}</p>
                {h.target && <p className="text-sm text-mute">{h.target}</p>}
              </div>
              <button
                onClick={async () => {
                  await supabase.from("homework").delete().eq("id", h.id);
                  refresh();
                }}
                className="px-1 text-lg text-mute"
                aria-label={`${h.name} 삭제`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------------- 기록 폼 ---------------- */

type DraftSet = { w: string; r: string };
type DraftEx = { key: number; name: string; sets: DraftSet[] };

let keySeq = 0;
const toDraft = (e?: ExerciseEntry): DraftEx => ({
  key: ++keySeq,
  name: e?.name ?? "",
  sets: e?.sets.length ? e.sets.map((s) => ({ w: s.w == null ? "" : String(s.w), r: s.r == null ? "" : String(s.r) })) : [{ w: "", r: "" }],
});

function previous(history: Workout[], name: string, beforeDay: string, skipId?: string) {
  const n = name.trim();
  if (!n) return null;
  for (const w of history) {
    if (w.id === skipId || w.done_on > beforeDay) continue;
    const e = w.exercises.find((x) => x.name === n);
    if (e) return { day: w.done_on, e };
  }
  return null;
}

function WorkoutForm({
  mid,
  me,
  initial,
  history,
  onDone,
}: {
  mid: string;
  me: Profile;
  initial: Workout | null;
  history: Workout[];
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [day, setDay] = useState(initial?.done_on ?? localDay());
  const [kind, setKind] = useState<"pt" | "self">(initial?.kind ?? "self");
  const [exs, setExs] = useState<DraftEx[]>(initial?.exercises.length ? initial.exercises.map(toDraft) : [toDraft()]);
  const [memo, setMemo] = useState(initial?.memo ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const names = [...new Set(history.flatMap((w) => w.exercises.map((e) => e.name)))].sort((a, b) => a.localeCompare(b, "ko"));

  const patch = (key: number, fn: (e: DraftEx) => DraftEx) => setExs((xs) => xs.map((e) => (e.key === key ? fn(e) : e)));
  const num = (v: string, dec: boolean) => (dec ? v.replace(/[^\d.]/g, "") : v.replace(/\D/g, ""));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const exercises: ExerciseEntry[] = exs
      .filter((x) => x.name.trim())
      .map((x) => ({
        name: x.name.trim(),
        sets: x.sets
          .filter((s) => s.w !== "" || s.r !== "")
          .map((s) => ({ w: s.w === "" ? null : Number(s.w), r: s.r === "" ? null : Number(s.r) })),
      }));
    if (!exercises.length && !memo.trim()) return setErr("종목이나 메모를 하나 이상 적어 주세요.");
    setBusy(true);
    setErr("");
    const row = { done_on: day, kind, exercises, memo: memo.trim() || null };
    const { error } = initial
      ? await supabase.from("workouts").update({ ...row, updated_at: new Date().toISOString() }).eq("id", initial.id)
      : await supabase.from("workouts").insert({ ...row, membership_id: mid, author_id: me.id });
    setBusy(false);
    if (error) return setErr(errText(error, "저장하지 못했어요."));
    qc.invalidateQueries({ queryKey: ["workouts", mid] });
    onDone();
  };

  return (
    <form onSubmit={save} className="card space-y-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">{initial ? "기록 수정" : "운동 기록"}</h2>
        <input type="date" value={day} max={localDay()} onChange={(e) => setDay(e.target.value)} className="rounded-lg border border-line px-2 py-1 text-sm" aria-label="날짜" />
      </div>
      <div className="grid grid-cols-2 rounded-xl bg-paper p-1">
        {(["self", "pt"] as const).map((k) => (
          <button
            type="button"
            key={k}
            onClick={() => setKind(k)}
            className={`h-9 rounded-lg text-sm font-semibold ${kind === k ? "bg-white shadow-sm" : "text-mute"}`}
          >
            {k === "pt" ? "PT" : "개인 운동"}
          </button>
        ))}
      </div>

      <datalist id="ex-names">
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      {exs.map((x) => {
        const prev = previous(history, x.name, day, initial?.id);
        return (
          <div key={x.key} className="rounded-xl bg-paper p-3">
            <div className="flex items-center gap-2">
              <input
                list="ex-names"
                value={x.name}
                onChange={(e) => patch(x.key, (d) => ({ ...d, name: e.target.value }))}
                placeholder="종목 (예: 스쿼트)"
                className="min-w-0 flex-1 border-b border-line bg-transparent py-1.5 font-semibold outline-none focus:border-accent"
                aria-label="종목"
              />
              <button type="button" onClick={() => setExs((xs) => xs.filter((d) => d.key !== x.key))} className="text-sm text-mute">
                삭제
              </button>
            </div>
            {prev && (
              <p className="mt-1.5 text-xs text-accent">
                지난번 {fmtDate(dayToDate(prev.day))} · {fmtSets(prev.e.sets) || "세트 기록 없음"}
              </p>
            )}
            {x.sets.map((s, i) => (
              <div key={i} className="mt-2 grid grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)_1.5rem] items-center gap-2">
                <span className="text-xs text-mute">{i + 1}세트</span>
                <label className="flex items-center rounded-lg border border-line bg-white px-2 focus-within:border-accent">
                  <input
                    inputMode="decimal"
                    value={s.w}
                    onChange={(e) => patch(x.key, (d) => ({ ...d, sets: d.sets.map((y, j) => (j === i ? { ...y, w: num(e.target.value, true) } : y)) }))}
                    className="tabular w-full min-w-0 bg-transparent py-2 text-right outline-none"
                    aria-label={`${i + 1}세트 무게`}
                  />
                  <span className="ml-1 text-xs text-mute">kg</span>
                </label>
                <label className="flex items-center rounded-lg border border-line bg-white px-2 focus-within:border-accent">
                  <input
                    inputMode="numeric"
                    value={s.r}
                    onChange={(e) => patch(x.key, (d) => ({ ...d, sets: d.sets.map((y, j) => (j === i ? { ...y, r: num(e.target.value, false) } : y)) }))}
                    className="tabular w-full min-w-0 bg-transparent py-2 text-right outline-none"
                    aria-label={`${i + 1}세트 횟수`}
                  />
                  <span className="ml-1 text-xs text-mute">회</span>
                </label>
                <button
                  type="button"
                  onClick={() => patch(x.key, (d) => ({ ...d, sets: d.sets.filter((_, j) => j !== i) }))}
                  className="text-mute"
                  aria-label="세트 삭제"
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              // 같은 무게로 여러 세트 할 때 편하도록 직전 세트를 복사
              onClick={() => patch(x.key, (d) => ({ ...d, sets: [...d.sets, { ...(d.sets.at(-1) ?? { w: "", r: "" }) }] }))}
              className="mt-2 text-sm font-semibold text-accent"
            >
              + 세트 추가
            </button>
          </div>
        );
      })}
      <button type="button" onClick={() => setExs((xs) => [...xs, toDraft()])} className="w-full rounded-xl border border-dashed border-line py-2.5 text-sm font-semibold text-mute">
        + 종목 추가
      </button>
      <textarea
        rows={2}
        value={memo}
        onChange={(e) => setMemo(e.target.value)}
        maxLength={2000}
        placeholder={kind === "pt" ? "트레이너 피드백, 자세 교정 포인트" : "컨디션, 느낀 점"}
        className="input resize-none"
      />
      <div className="flex gap-2">
        <button type="button" onClick={onDone} className="btn flex-1">
          취소
        </button>
        <button disabled={busy} className="btn-pri flex-[2]">
          저장
        </button>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </form>
  );
}

/* ---------------- 무게 변화 ---------------- */

function Progress({ workouts }: { workouts: Workout[] }) {
  const names = [...new Set(workouts.flatMap((w) => w.exercises.filter((e) => e.sets.some((s) => s.w != null)).map((e) => e.name)))];
  const [pick, setPick] = useState("");
  const name = names.includes(pick) ? pick : names[0];
  if (!name) return null;

  const byDay = new Map<string, number>();
  workouts.forEach((w) =>
    w.exercises
      .filter((e) => e.name === name)
      .forEach((e) => e.sets.forEach((s) => s.w != null && byDay.set(w.done_on, Math.max(byDay.get(w.done_on) ?? 0, s.w)))),
  );
  const pts = [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, w]) => ({ day, w }));
  const first = pts[0];
  const last = pts.at(-1)!;
  const diff = Math.round((last.w - first.w) * 10) / 10;

  const W = 320, H = 120, P = { t: 10, r: 8, b: 20, l: 28 };
  let lo = Math.min(...pts.map((p) => p.w)), hi = Math.max(...pts.map((p) => p.w));
  if (lo === hi) { lo -= 5; hi += 5; }
  const X = (i: number) => P.l + (pts.length === 1 ? (W - P.l - P.r) / 2 : (i / (pts.length - 1)) * (W - P.l - P.r));
  const Y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  const short = (d: string) => d.slice(5).replace("-", "/");

  return (
    <section className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">무게 변화</h2>
        <select value={name} onChange={(e) => setPick(e.target.value)} className="max-w-[55%] rounded-lg border border-line bg-paper px-2 py-1 text-sm" aria-label="그래프에 표시할 종목">
          {names.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </div>
      <p className="tabular mt-2 text-sm">
        <b className="text-2xl">{last.w}kg</b>
        {pts.length > 1 && (
          <span className={`ml-2 ${diff >= 0 ? "text-accent" : "text-red-600"}`}>
            {diff >= 0 ? "+" : ""}
            {diff}kg ({short(first.day)}부터)
          </span>
        )}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full" role="img" aria-label={`${name} 최고 무게 변화`}>
        {[lo, hi].map((v) => (
          <g key={v}>
            <line x1={P.l} x2={W - P.r} y1={Y(v)} y2={Y(v)} stroke="var(--color-line)" />
            <text x={P.l - 5} y={Y(v) + 4} textAnchor="end" fontSize="10" fill="var(--color-mute)">{Math.round(v)}</text>
          </g>
        ))}
        <path d={pts.map((p, i) => `${i ? "L" : "M"}${X(i)},${Y(p.w)}`).join("")} fill="none" stroke="var(--color-accent)" strokeWidth="2" />
        {pts.map((p, i) => (
          <circle key={p.day} cx={X(i)} cy={Y(p.w)} r="3" fill="var(--color-accent)" />
        ))}
        <text x={X(0)} y={H - 4} fontSize="10" fill="var(--color-mute)">{short(first.day)}</text>
        {pts.length > 1 && (
          <text x={X(pts.length - 1)} y={H - 4} fontSize="10" textAnchor="end" fill="var(--color-mute)">{short(last.day)}</text>
        )}
      </svg>
    </section>
  );
}
