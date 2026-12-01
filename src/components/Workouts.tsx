"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check, Dumbbell, Plus, X } from "lucide-react";
import { useState } from "react";
import Comments from "@/components/Comments";
import {
  Badge,
  Button,
  Divider,
  Empty,
  ErrorText,
  Fab,
  Field,
  inputCls,
  List,
  ListRow,
  Section,
  Segmented,
  Sheet,
  TextAction,
} from "@/components/ui";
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
  const [detailId, setDetailId] = useState<string | null>(null);
  const detail = workouts.find((w) => w.id === detailId) ?? null;

  return (
    <div>
      <HomeworkList mid={mid} me={me} isTrainer={isTrainer} hasPartner={hasPartner} />
      <Divider />
      <Progress workouts={workouts} />
      <Section title="운동 기록">
        {workouts.length === 0 ? (
          <Empty
            icon={<Dumbbell className="size-9" strokeWidth={1.5} />}
            title="아직 기록이 없어요"
            sub={isTrainer ? "회원이 운동을 기록하면 여기에 보여요." : "기록해 두면 다음에 지난번 무게를 보면서 할 수 있어요."}
          />
        ) : (
          <List>
            {workouts.map((w) => {
              const cs = comments.filter((c) => c.target_type === "workout" && c.target_id === w.id).length;
              return (
                <ListRow
                  key={w.id}
                  onClick={() => setDetailId(w.id)}
                  chevron
                  leading={<Badge tone={w.kind === "pt" ? "solid" : "muted"}>{w.kind === "pt" ? "PT" : "개인"}</Badge>}
                  title={fmtDate(dayToDate(w.done_on))}
                  sub={w.exercises.map((e) => e.name).join(", ") || w.memo || "메모"}
                  trailing={cs > 0 ? <span className="text-[13px] text-mute">코멘트 {cs}</span> : undefined}
                />
              );
            })}
          </List>
        )}
      </Section>

      <Fab onClick={() => setEditing("new")} icon={<Plus className="size-5" />} label="운동 기록" />

      {editing && (
        <WorkoutForm
          key={editing === "new" ? "new" : editing.id}
          mid={mid}
          me={me}
          initial={editing === "new" ? null : editing}
          history={workouts}
          onClose={() => setEditing(null)}
        />
      )}
      {detail && !editing && (
        <WorkoutDetail
          w={detail}
          me={me}
          mid={mid}
          names={names}
          isTrainer={isTrainer}
          hasPartner={hasPartner}
          comments={comments.filter((c) => c.target_type === "workout" && c.target_id === detail.id)}
          onEdit={() => setEditing(detail)}
          onClose={() => setDetailId(null)}
        />
      )}
    </div>
  );
}

function WorkoutDetail({
  w, me, mid, names, isTrainer, hasPartner, comments, onEdit, onClose,
}: {
  w: Workout; me: Profile; mid: string; names: Record<string, string>; isTrainer: boolean; hasPartner: boolean;
  comments: import("@/lib/types").Comment[]; onEdit: () => void; onClose: () => void;
}) {
  const qc = useQueryClient();
  const [ask, setAsk] = useState(false);
  const mine = w.author_id === me.id;
  return (
    <Sheet title={fmtDate(dayToDate(w.done_on))} onClose={onClose}
      footer={mine ? (
        ask ? (
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setAsk(false)}>취소</Button>
            <Button variant="danger" className="flex-1" onClick={async () => {
              await supabase.from("workouts").delete().eq("id", w.id);
              qc.invalidateQueries({ queryKey: ["workouts", mid] });
              onClose();
            }}>삭제</Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setAsk(true)}>삭제</Button>
            <Button className="flex-[2]" onClick={onEdit}>수정</Button>
          </div>
        )
      ) : undefined}>
      <Badge tone={w.kind === "pt" ? "solid" : "muted"}>{w.kind === "pt" ? "PT" : "개인 운동"}</Badge>
      <div className="mt-4 divide-y divide-line">
        {w.exercises.map((e, i) => (
          <div key={i} className="flex justify-between gap-3 py-3 text-[15px]">
            <span className="font-semibold">{e.name}</span>
            <span className="tabular text-right text-mute">{fmtSets(e.sets)}</span>
          </div>
        ))}
      </div>
      {w.memo && <p className="mt-3 rounded-lg bg-paper p-3.5 text-[14px] leading-relaxed whitespace-pre-wrap">{w.memo}</p>}
      {hasPartner && (
        <div className="mt-6">
          <p className="mb-2 text-[13px] font-medium text-mute">코멘트</p>
          <Comments mid={mid} type="workout" targetId={w.id} comments={comments} me={me} names={names}
            placeholder={isTrainer ? "피드백 남기기" : "답글"} canNotify />
        </div>
      )}
    </Sheet>
  );
}

/* ---------------- 숙제 ---------------- */

function HomeworkList({ mid, me, isTrainer, hasPartner }: { mid: string; me: Profile; isTrainer: boolean; hasPartner: boolean }) {
  const qc = useQueryClient();
  const { data = [] } = useHomework(mid);
  const [adding, setAdding] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["homework", mid] });
  const done = data.filter((h) => h.done).length;

  return (
    <Section
      title={<>숙제 루틴 {data.length > 0 && <span className="tabular ml-1 text-[15px] font-medium text-mute">{done}/{data.length}</span>}</>}
      action={
        <div className="flex">
          {done > 0 && (
            <TextAction onClick={async () => {
              await supabase.from("homework").delete().eq("membership_id", mid).eq("done", true);
              refresh();
            }}>완료 정리</TextAction>
          )}
          <TextAction onClick={() => setAdding(true)}>추가</TextAction>
        </div>
      }
    >
      {data.length === 0 ? (
        <button onClick={() => setAdding(true)} className="w-full rounded-lg bg-paper px-4 py-4 text-left text-[14px] text-mute">
          {isTrainer ? "다음 개인 운동 때 할 숙제를 내 주세요" : "트레이너가 내 준 숙제나 혼자 할 루틴을 적어 두세요"}
        </button>
      ) : (
        <List>
          {data.map((h) => (
            <div key={h.id} className="-mx-5 flex min-h-[56px] items-center gap-3 px-5 py-2.5">
              <button
                onClick={async () => {
                  await supabase.from("homework").update({ done: !h.done }).eq("id", h.id);
                  refresh();
                }}
                aria-label={`${h.name} ${h.done ? "완료 취소" : "완료"}`}
                aria-pressed={h.done}
                className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${h.done ? "border-ink bg-ink text-white" : "border-[#d4d4d8]"}`}
              >
                {h.done && <Check className="size-3.5" strokeWidth={3.5} />}
              </button>
              <div className={`min-w-0 flex-1 ${h.done ? "text-mute line-through" : ""}`}>
                <p className="text-[15px] font-medium">{h.name}</p>
                {h.target && <p className="text-[13px] text-mute">{h.target}</p>}
              </div>
              <button
                onClick={async () => {
                  await supabase.from("homework").delete().eq("id", h.id);
                  refresh();
                }}
                className="-mr-2 flex size-9 items-center justify-center rounded-md text-[#a1a1aa] active:bg-paper"
                aria-label={`${h.name} 삭제`}
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </List>
      )}
      {adding && <AddHomework mid={mid} me={me} hasPartner={hasPartner} onClose={() => { setAdding(false); refresh(); }} />}
    </Section>
  );
}

function AddHomework({ mid, me, hasPartner, onClose }: { mid: string; me: Profile; hasPartner: boolean; onClose: () => void }) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    const { error } = await supabase.from("homework").insert({ membership_id: mid, created_by: me.id, name: name.trim(), target: target.trim() });
    if (!error && hasPartner) notify(mid, `숙제 추가: ${name.trim()}${target.trim() ? ` (${target.trim()})` : ""}`, "workout");
    onClose();
  };
  return (
    <Sheet title="숙제 추가" onClose={onClose} footer={<Button block disabled={busy || !name.trim()} onClick={add}>추가</Button>}>
      <div className="space-y-4">
        <Field label="종목"><input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="예: 힙힌지" className={inputCls} /></Field>
        <Field label="목표 (선택)"><input value={target} onChange={(e) => setTarget(e.target.value)} maxLength={100} placeholder="예: 3세트 × 15회" className={inputCls} /></Field>
      </div>
    </Sheet>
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

function WorkoutForm({ mid, me, initial, history, onClose }: { mid: string; me: Profile; initial: Workout | null; history: Workout[]; onClose: () => void }) {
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

  const save = async () => {
    const exercises: ExerciseEntry[] = exs
      .filter((x) => x.name.trim())
      .map((x) => ({
        name: x.name.trim(),
        sets: x.sets.filter((s) => s.w !== "" || s.r !== "").map((s) => ({ w: s.w === "" ? null : Number(s.w), r: s.r === "" ? null : Number(s.r) })),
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
    onClose();
  };

  const setInput = "tabular h-11 w-full min-w-0 rounded-lg bg-paper pr-9 pl-3 text-right text-base outline-none focus:bg-white focus:ring-1 focus:ring-ink";

  return (
    <Sheet title={initial ? "기록 수정" : "운동 기록"} onClose={onClose} full
      footer={<Button block disabled={busy} onClick={save}>저장</Button>}>
      <div className="space-y-4">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
          <Field label="날짜"><input type="date" value={day} max={localDay()} onChange={(e) => setDay(e.target.value)} className={inputCls} /></Field>
          <Field label="종류"><Segmented options={[["self", "개인"], ["pt", "PT"]]} value={kind} onChange={setKind} /></Field>
        </div>

        <datalist id="ex-names">{names.map((n) => <option key={n} value={n} />)}</datalist>

        {exs.map((x, xi) => {
          const prev = previous(history, x.name, day, initial?.id);
          return (
            <div key={x.key} className="rounded-xl border border-line p-4">
              <div className="flex items-center gap-2">
                <span className="tabular text-[13px] font-semibold text-mute">{xi + 1}</span>
                <input list="ex-names" value={x.name} onChange={(e) => patch(x.key, (d) => ({ ...d, name: e.target.value }))}
                  placeholder="종목 (예: 스쿼트)" aria-label="종목"
                  className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none placeholder:font-normal placeholder:text-[#a1a1aa]" />
                <button type="button" onClick={() => setExs((xs) => xs.filter((d) => d.key !== x.key))} aria-label="종목 삭제"
                  className="-mr-2 flex size-8 items-center justify-center rounded-md text-[#a1a1aa]"><X className="size-4" /></button>
              </div>
              {prev && <p className="mt-1 text-[12px] text-mute">지난번 {fmtDate(dayToDate(prev.day))} · {fmtSets(prev.e.sets) || "세트 기록 없음"}</p>}
              <div className="mt-3 grid grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,1fr)_1.75rem] items-center gap-x-2 gap-y-2">
                <span className="text-[11px] text-mute">세트</span>
                <span className="text-[11px] text-mute">무게</span>
                <span className="text-[11px] text-mute">횟수</span>
                <span />
                {x.sets.map((s, i) => (
                  <Row key={i}>
                    <span className="tabular text-[14px] font-semibold">{i + 1}</span>
                    <label className="relative">
                      <input inputMode="decimal" value={s.w} aria-label={`${i + 1}세트 무게`} className={setInput}
                        onChange={(e) => patch(x.key, (d) => ({ ...d, sets: d.sets.map((y, j) => (j === i ? { ...y, w: num(e.target.value, true) } : y)) }))} />
                      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[12px] text-mute">kg</span>
                    </label>
                    <label className="relative">
                      <input inputMode="numeric" value={s.r} aria-label={`${i + 1}세트 횟수`} className={setInput}
                        onChange={(e) => patch(x.key, (d) => ({ ...d, sets: d.sets.map((y, j) => (j === i ? { ...y, r: num(e.target.value, false) } : y)) }))} />
                      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[12px] text-mute">회</span>
                    </label>
                    <button type="button" aria-label="세트 삭제" onClick={() => patch(x.key, (d) => ({ ...d, sets: d.sets.filter((_, j) => j !== i) }))}
                      className="flex size-7 items-center justify-center text-[#a1a1aa]"><X className="size-4" /></button>
                  </Row>
                ))}
              </div>
              {/* 같은 무게로 여러 세트 할 때 편하도록 직전 세트를 복사 */}
              <Button type="button" variant="secondary" size="sm" block className="mt-3"
                onClick={() => patch(x.key, (d) => ({ ...d, sets: [...d.sets, { ...(d.sets.at(-1) ?? { w: "", r: "" }) }] }))}>
                <Plus className="size-4" /> 세트 추가
              </Button>
            </div>
          );
        })}
        <Button type="button" variant="outline" size="md" block onClick={() => setExs((xs) => [...xs, toDraft()])}>
          <Plus className="size-4" /> 종목 추가
        </Button>
        <Field label="메모">
          <textarea rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={2000}
            placeholder={kind === "pt" ? "트레이너 피드백, 자세 교정 포인트" : "컨디션, 느낀 점"}
            className="w-full resize-none rounded-lg border border-transparent bg-paper p-3.5 text-base outline-none placeholder:text-[#a1a1aa] focus:border-ink focus:bg-white" />
        </Field>
        <ErrorText>{err}</ErrorText>
      </div>
    </Sheet>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

/* ---------------- 무게 변화 ---------------- */

function Progress({ workouts }: { workouts: Workout[] }) {
  const names = [...new Set(workouts.flatMap((w) => w.exercises.filter((e) => e.sets.some((s) => s.w != null)).map((e) => e.name)))];
  const [pick, setPick] = useState("");
  const name = names.includes(pick) ? pick : names[0];
  if (!name) return null;

  const byDay = new Map<string, number>();
  workouts.forEach((w) =>
    w.exercises.filter((e) => e.name === name).forEach((e) => e.sets.forEach((s) => s.w != null && byDay.set(w.done_on, Math.max(byDay.get(w.done_on) ?? 0, s.w)))),
  );
  const pts = [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, w]) => ({ day, w }));
  const first = pts[0];
  const last = pts.at(-1)!;
  const diff = Math.round((last.w - first.w) * 10) / 10;

  const W = 340, H = 120, P = { t: 10, r: 8, b: 20, l: 28 };
  let lo = Math.min(...pts.map((p) => p.w)), hi = Math.max(...pts.map((p) => p.w));
  if (lo === hi) { lo -= 5; hi += 5; }
  const X = (i: number) => P.l + (pts.length === 1 ? (W - P.l - P.r) / 2 : (i / (pts.length - 1)) * (W - P.l - P.r));
  const Y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  const short = (d: string) => d.slice(5).replace("-", "/");

  return (
    <>
      <Section title="무게 변화">
        <div className="-mx-5 mb-3 flex gap-2 overflow-x-auto px-5">
          {names.map((n) => (
            <button key={n} onClick={() => setPick(n)}
              className={`h-8 shrink-0 rounded-full border px-3 text-[13px] font-medium ${n === name ? "border-ink bg-ink text-white" : "border-line"}`}>
              {n}
            </button>
          ))}
        </div>
        <p className="tabular">
          <span className="text-[26px] font-bold">{last.w}kg</span>
          {pts.length > 1 && <span className="ml-2 text-[14px] font-medium text-mute">{diff >= 0 ? "+" : ""}{diff}kg · {short(first.day)}부터</span>}
        </p>
        <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={`${name} 최고 무게 변화`}>
          {[lo, hi].map((v) => (
            <g key={v}>
              <line x1={P.l} x2={W - P.r} y1={Y(v)} y2={Y(v)} stroke="#e4e4e7" strokeDasharray="3 3" />
              <text x={P.l - 6} y={Y(v) + 4} textAnchor="end" fontSize="10" fill="#8a8a8f">{Math.round(v)}</text>
            </g>
          ))}
          <path d={pts.map((p, i) => `${i ? "L" : "M"}${X(i)},${Y(p.w)}`).join("")} fill="none" stroke="#111" strokeWidth="2" />
          {pts.map((p, i) => <circle key={p.day} cx={X(i)} cy={Y(p.w)} r="3.5" fill="#fff" stroke="#111" strokeWidth="2" />)}
          <text x={X(0)} y={H - 4} fontSize="10" fill="#8a8a8f">{short(first.day)}</text>
          {pts.length > 1 && <text x={X(pts.length - 1)} y={H - 4} fontSize="10" textAnchor="end" fill="#8a8a8f">{short(last.day)}</text>}
        </svg>
      </Section>
      <Divider />
    </>
  );
}
