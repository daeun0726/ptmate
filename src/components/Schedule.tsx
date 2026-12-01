"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CalendarClock, CalendarPlus, ChevronRight } from "lucide-react";
import { useState } from "react";
import {
  Badge,
  Button,
  Chip,
  Divider,
  Empty,
  ErrorText,
  Fab,
  Field,
  inputCls,
  List,
  ListRow,
  Notice,
  Section,
  Sheet,
  TextAction,
} from "@/components/ui";
import { dayDiff, fmtDate, fmtDateTime, fmtTime, localDay } from "@/lib/format";
import { errText, notify, rpc, useSessions, useSlots } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { useNow } from "@/lib/useNow";
import type { Membership, Profile, PtSession, Slot } from "@/lib/types";

type Usage = { total: number; used: number; remaining: number; booked: number; charged: number };
type Props = {
  membership: Membership;
  me: Profile;
  isTrainer: boolean;
  solo: boolean;
  names: Record<string, string>;
  usage: Usage;
  onOpenSettings: () => void;
};

export default function Schedule({ membership: m, me, isTrainer, solo, names, usage: u, onOpenSettings }: Props) {
  const mid = m.id;
  const qc = useQueryClient();
  const now = useNow();
  const { data = [] } = useSessions(mid);
  const slots = useSlots(m.trainer_id);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [sheet, setSheet] = useState<"propose" | "slots" | "past" | null>(null);
  const [detail, setDetail] = useState<PtSession | null>(null);

  const future = (s: PtSession) => new Date(s.starts_at).getTime() > now;
  const proposals = data.filter((s) => s.status === "proposed" && future(s));
  const cancelReqs = data.filter((s) => s.status === "cancel_requested" && future(s));
  const upcoming = data.filter((s) => s.status === "confirmed" && future(s));
  const past = data
    .filter((s) => ((s.status === "confirmed" || s.status === "cancel_requested") && !future(s)) || (s.status === "cancelled" && s.charged))
    .reverse();
  const openSlots = (slots.data ?? []).filter((x) => !x.session_id);

  const run = async (id: string, fn: () => Promise<unknown>, push?: string) => {
    setBusyId(id);
    setErr("");
    try {
      await fn();
      if (push && !solo) notify(mid, push, "schedule");
      setDetail(null);
    } catch (e) {
      setErr(errText(e));
    }
    setBusyId(null);
    qc.invalidateQueries({ queryKey: ["sessions", mid] });
    qc.invalidateQueries({ queryKey: ["slots"] });
  };
  const who = (id: string | null) => (id === me.id ? "내가" : `${names[id ?? ""] ?? "상대"}님이`);
  const pct = Math.min((u.used / Math.max(u.total, 1)) * 100, 100);

  return (
    <div>
      {/* 횟수 요약 */}
      <section className="pt-2 pb-6">
        <p className="text-[13px] font-medium text-mute">남은 PT</p>
        <div className="mt-1 flex items-end justify-between">
          <p className="tabular text-[34px] leading-none font-bold">
            {u.remaining}
            <span className="ml-1 text-lg font-semibold text-mute">/ {u.total}회</span>
          </p>
          <button onClick={onOpenSettings} className="flex items-center text-[13px] font-medium text-mute">
            재등록 <ChevronRight className="size-4" />
          </button>
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-paper">
          <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
        </div>
        <div className="tabular mt-3 flex gap-4 text-[13px] text-mute">
          <span>사용 <b className="font-semibold text-ink">{u.used}</b></span>
          <span>예약 <b className="font-semibold text-ink">{u.booked}</b></span>
          {u.charged > 0 && <span>늦은 취소 <b className="font-semibold text-ink">{u.charged}</b></span>}
        </div>
        {solo && (
          <div className="mt-4">
            <Notice onClick={onOpenSettings}>
              {isTrainer ? (
                <>회원 연결 대기 중 · 초대 코드 <b className="tabular">{m.invite_code}</b></>
              ) : (
                <>혼자 기록 중이에요. <b>트레이너 초대하기</b></>
              )}
            </Notice>
          </div>
        )}
        <ErrorText>{err}</ErrorText>
      </section>

      {(proposals.length > 0 || cancelReqs.length > 0) && (
        <>
          <Divider />
          <Section title="확인이 필요해요">
            <div className="space-y-2.5">
              {proposals.map((s) => {
                const mine = s.proposed_by === me.id;
                return (
                  <ActionCard
                    key={s.id}
                    label={mine ? "보낸 제안" : "받은 제안"}
                    title={fmtDateTime(s.starts_at)}
                    sub={`${who(s.proposed_by)} 제안 · ${s.duration_min}분${s.note ? ` · ${s.note}` : ""}`}
                  >
                    {mine ? (
                      <Button size="sm" variant="outline" disabled={busyId === s.id} onClick={() => run(s.id, () => rpc("withdraw_session", { sid: s.id }))}>
                        제안 철회
                      </Button>
                    ) : (
                      <>
                        <Button size="sm" variant="outline" className="flex-1" disabled={busyId === s.id}
                          onClick={() => run(s.id, () => rpc("respond_session", { sid: s.id, accept: false }), `${fmtDateTime(s.starts_at)} 제안 거절`)}>
                          거절
                        </Button>
                        <Button size="sm" className="flex-1" disabled={busyId === s.id}
                          onClick={() => run(s.id, () => rpc("respond_session", { sid: s.id, accept: true }), `${fmtDateTime(s.starts_at)} PT 확정`)}>
                          수락
                        </Button>
                      </>
                    )}
                  </ActionCard>
                );
              })}
              {cancelReqs.map((s) => {
                const mine = s.cancel_requested_by === me.id;
                const willCharge = s.late_cancel && m.late_cancel_charge && s.cancel_requested_by === m.member_id;
                return (
                  <ActionCard
                    key={s.id}
                    label={mine ? "보낸 취소 요청" : "받은 취소 요청"}
                    title={fmtDateTime(s.starts_at)}
                    sub={`${who(s.cancel_requested_by)} 취소 요청${s.cancel_reason ? ` · ${s.cancel_reason}` : ""}`}
                    note={willCharge ? `${m.late_cancel_hours}시간 이내 취소라 승인되면 1회 차감돼요.` : undefined}
                  >
                    {mine ? (
                      <Button size="sm" variant="outline" disabled={busyId === s.id}
                        onClick={() => run(s.id, () => rpc("withdraw_session", { sid: s.id }), `${fmtDateTime(s.starts_at)} 취소 요청 철회`)}>
                        요청 철회
                      </Button>
                    ) : (
                      <>
                        <Button size="sm" variant="outline" className="flex-1" disabled={busyId === s.id}
                          onClick={() => run(s.id, () => rpc("resolve_cancel", { sid: s.id, approve: false }), `${fmtDateTime(s.starts_at)} 일정 유지`)}>
                          일정 유지
                        </Button>
                        <Button size="sm" className="flex-1" disabled={busyId === s.id}
                          onClick={() => run(s.id, () => rpc("resolve_cancel", { sid: s.id, approve: true }), `${fmtDateTime(s.starts_at)} 취소 승인`)}>
                          취소 승인
                        </Button>
                      </>
                    )}
                  </ActionCard>
                );
              })}
            </div>
          </Section>
        </>
      )}

      <Divider />
      <Section title="예정된 PT" action={past.length > 0 && <TextAction onClick={() => setSheet("past")}>지난 PT {past.length}</TextAction>}>
        {upcoming.length === 0 ? (
          <Empty icon={<CalendarClock className="size-9" strokeWidth={1.5} />} title="확정된 일정이 없어요" sub={solo ? "아래 버튼으로 일정을 추가하세요." : "시간을 제안하거나 트레이너 가능 시간에서 골라 보세요."} />
        ) : (
          <List>
            {upcoming.map((s) => {
              const dd = dayDiff(s.starts_at);
              return (
                <ListRow
                  key={s.id}
                  onClick={() => setDetail(s)}
                  chevron
                  leading={
                    <div className="tabular flex w-12 shrink-0 flex-col items-center">
                      <span className="text-[12px] font-semibold text-mute">{dd === 0 ? "오늘" : `D-${dd}`}</span>
                      <span className="text-[17px] font-bold">{new Date(s.starts_at).getDate()}일</span>
                    </div>
                  }
                  title={`${fmtTime(s.starts_at)} · ${s.duration_min}분`}
                  sub={`${fmtDate(s.starts_at)}${s.note ? ` · ${s.note}` : ""}`}
                />
              );
            })}
          </List>
        )}
      </Section>

      {!isTrainer && m.trainer_id && (
        <>
          <Divider />
          <OpenSlots slots={openSlots} busyId={busyId}
            onBook={(sl) => run(sl.id, () => rpc("book_slot", { slot: sl.id, mid }), `${fmtDateTime(sl.starts_at)} 예약했어요`)} />
        </>
      )}

      {isTrainer && (
        <>
          <Divider />
          <Section title="내 가능 시간" action={<TextAction onClick={() => setSheet("slots")}>관리</TextAction>}>
            <p className="mb-3 text-[13px] text-mute">연결된 모든 회원에게 보이고, 회원이 고르면 바로 확정돼요.</p>
            <SlotSummary slots={slots.data ?? []} onOpen={() => setSheet("slots")} />
          </Section>
        </>
      )}

      <Fab onClick={() => setSheet("propose")} icon={<CalendarPlus className="size-5" />} label={solo ? "일정 추가" : "시간 제안"} />

      {sheet === "propose" && (
        <ProposeSheet mid={mid} solo={solo} onClose={() => setSheet(null)} onDone={(text) => !solo && notify(mid, text, "schedule")} />
      )}
      {sheet === "slots" && <ManageSlots trainerId={me.id} slots={slots.data ?? []} onClose={() => setSheet(null)} />}
      {sheet === "past" && (
        <Sheet title="지난 PT" onClose={() => setSheet(null)}>
          <List>
            {past.map((s, i) => (
              <ListRow key={s.id} title={fmtDateTime(s.starts_at)}
                sub={s.status === "cancelled" ? "늦은 취소 · 1회 차감" : `${s.duration_min}분`}
                trailing={<span className="tabular text-[13px] text-mute">{m.used_before + past.length - i}회차</span>} />
            ))}
          </List>
        </Sheet>
      )}
      {detail && (
        <SessionSheet s={detail} m={m} isMember={!isTrainer} solo={solo} busy={busyId === detail.id} onClose={() => setDetail(null)}
          onCancel={(reason) => run(detail.id, () => rpc("request_cancel", { sid: detail.id, reason }), `${fmtDateTime(detail.starts_at)} 취소 요청${reason ? ` · ${reason}` : ""}`)} />
      )}
    </div>
  );
}

function ActionCard({ label, title, sub, note, children }: { label: string; title: string; sub: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line p-4">
      <Badge tone="muted">{label}</Badge>
      <p className="mt-2 text-[16px] font-bold">{title}</p>
      <p className="mt-0.5 text-[13px] text-mute">{sub}</p>
      {note && <p className="mt-2 text-[13px] font-semibold">{note}</p>}
      <div className="mt-3 flex gap-2">{children}</div>
    </div>
  );
}

function SessionSheet({ s, m, isMember, solo, busy, onClose, onCancel }: {
  s: PtSession; m: Membership; isMember: boolean; solo: boolean; busy: boolean; onClose: () => void; onCancel: (reason: string) => void;
}) {
  const now = useNow();
  const [reason, setReason] = useState("");
  const hoursLeft = (new Date(s.starts_at).getTime() - now) / 3_600_000;
  const lateWarn = !solo && isMember && m.late_cancel_charge && hoursLeft < m.late_cancel_hours;
  return (
    <Sheet title="일정" onClose={onClose}
      footer={<Button block variant="danger" disabled={busy} onClick={() => onCancel(reason.trim())}>{solo ? "일정 취소" : "취소 요청 보내기"}</Button>}>
      <p className="text-[22px] font-bold">{fmtDateTime(s.starts_at)}</p>
      <p className="mt-1 text-[14px] text-mute">{s.duration_min}분{s.note ? ` · ${s.note}` : ""}</p>
      {!solo && (
        <div className="mt-6 space-y-3">
          <p className="text-[14px] leading-relaxed">취소하려면 상대의 승인이 필요해요.</p>
          {lateWarn && <Notice><b>시작 {m.late_cancel_hours}시간 이내라 승인되면 1회 차감돼요.</b></Notice>}
          <Field label="취소 사유 (선택)">
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="예: 야근" className={inputCls} />
          </Field>
        </div>
      )}
    </Sheet>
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
    <Section title="트레이너 가능 시간">
      <p className="mb-3 text-[13px] text-mute">고르면 바로 확정돼요.</p>
      {slots.length === 0 ? (
        <p className="py-4 text-[14px] text-mute">트레이너가 열어 둔 시간이 아직 없어요.</p>
      ) : (
        <div className="space-y-4">
          {groupByDay(slots).map(([day, list]) => (
            <div key={day}>
              <p className="mb-2 text-[13px] font-semibold">{fmtDate(list[0].starts_at)}</p>
              <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
                {list.map((sl) => (
                  <Chip key={sl.id} on={pick?.id === sl.id} onClick={() => setPick(pick?.id === sl.id ? null : sl)}>
                    {fmtTime(sl.starts_at)}
                  </Chip>
                ))}
              </div>
            </div>
          ))}
          {pick && (
            <Button block disabled={busyId === pick.id} onClick={() => onBook(pick)}>
              {fmtDateTime(pick.starts_at)} 예약하기
            </Button>
          )}
        </div>
      )}
    </Section>
  );
}

function SlotSummary({ slots, onOpen }: { slots: Slot[]; onOpen: () => void }) {
  if (!slots.length) return <Button variant="secondary" size="md" block onClick={onOpen}>가능 시간 열기</Button>;
  return (
    <div className="space-y-3">
      {groupByDay(slots).slice(0, 3).map(([d, list]) => (
        <div key={d}>
          <p className="mb-2 text-[13px] font-semibold">{fmtDate(list[0].starts_at)}</p>
          <div className="flex flex-wrap gap-1.5">
            {list.map((sl) => (
              <span key={sl.id} className={`tabular inline-flex h-8 items-center rounded-full px-3 text-[13px] font-medium ${sl.session_id ? "bg-ink text-white" : "border border-line"}`}>
                {fmtTime(sl.starts_at)}{sl.session_id ? " 예약됨" : ""}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 06~22시

function ManageSlots({ trainerId, slots, onClose }: { trainerId: string; slots: Slot[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [day, setDay] = useState(localDay());
  const [hours, setHours] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const now = useNow();

  const ofDay = slots.filter((s) => localDay(new Date(s.starts_at)) === day);
  const taken = new Map(ofDay.map((s) => [new Date(s.starts_at).getHours(), s]));
  const nowH = new Date(now).getHours();

  const save = async () => {
    setBusy(true);
    setErr("");
    const [y, mo, d] = day.split("-").map(Number);
    const { error } = await supabase
      .from("availability_slots")
      .insert(hours.map((h) => ({ trainer_id: trainerId, starts_at: new Date(y, mo - 1, d, h).toISOString() })));
    setBusy(false);
    if (error) return setErr(errText(error, "저장하지 못했어요."));
    setHours([]);
    qc.invalidateQueries({ queryKey: ["slots", trainerId] });
  };
  const remove = async (id: string) => {
    await supabase.from("availability_slots").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["slots", trainerId] });
  };

  return (
    <Sheet title="가능 시간 관리" onClose={onClose} full
      footer={<Button block disabled={busy || !hours.length} onClick={save}>{hours.length ? `${hours.length}개 시간 열기` : "열 시간을 골라 주세요"}</Button>}>
      <Field label="날짜">
        <input type="date" value={day} min={localDay()} onChange={(e) => { setDay(e.target.value); setHours([]); }} className={inputCls} />
      </Field>
      <p className="mt-5 mb-2 text-[13px] font-medium text-mute">시간 · 이미 연 시간을 누르면 닫혀요</p>
      <div className="grid grid-cols-4 gap-2">
        {HOURS.map((h) => {
          const slot = taken.get(h);
          const pastHour = day === localDay() && h <= nowH;
          const on = hours.includes(h);
          if (slot)
            return (
              <button key={h} disabled={!!slot.session_id} onClick={() => remove(slot.id)}
                className={`tabular h-11 rounded-lg text-sm font-semibold ${slot.session_id ? "bg-paper text-mute" : "bg-ink text-white"}`}
                aria-label={`${h}시 ${slot.session_id ? "예약됨" : "열림, 눌러서 닫기"}`}>
                {slot.session_id ? "예약됨" : `${String(h).padStart(2, "0")}:00`}
              </button>
            );
          return (
            <button key={h} disabled={pastHour}
              onClick={() => setHours((xs) => (on ? xs.filter((x) => x !== h) : [...xs, h].sort((a, b) => a - b)))}
              className={`tabular h-11 rounded-lg border text-sm font-semibold disabled:opacity-25 ${on ? "border-ink bg-ink/85 text-white" : "border-line"}`}>
              {String(h).padStart(2, "0")}:00
            </button>
          );
        })}
      </div>
      <ErrorText>{err}</ErrorText>
    </Sheet>
  );
}

function ProposeSheet({ mid, solo, onClose, onDone }: { mid: string; solo: boolean; onClose: () => void; onDone: (text: string) => void }) {
  const qc = useQueryClient();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("19:00");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async () => {
    const starts = new Date(`${date}T${time}`);
    if (starts.getTime() < Date.now()) return setErr("지난 시간은 고를 수 없어요.");
    setBusy(true);
    setErr("");
    try {
      await rpc("propose_session", { mid, at: starts.toISOString(), note: note.trim() || null });
      onDone(`${fmtDateTime(starts)} PT 어떠세요?${note.trim() ? ` (${note.trim()})` : ""}`);
      qc.invalidateQueries({ queryKey: ["sessions", mid] });
      onClose();
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  };

  return (
    <Sheet title={solo ? "일정 추가" : "시간 제안"} onClose={onClose}
      footer={<Button block disabled={busy || !date} onClick={submit}>{solo ? "추가" : "제안 보내기"}</Button>}>
      {!solo && <p className="mb-5 text-[14px] text-mute">상대가 수락하면 확정돼요.</p>}
      <div className="space-y-4">
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2">
          <Field label="날짜"><input type="date" min={localDay()} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
          <Field label="시간"><input type="time" step={600} value={time} onChange={(e) => setTime(e.target.value)} className={inputCls} /></Field>
        </div>
        <Field label="메모 (선택)">
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="예: 하체 위주로" className={inputCls} />
        </Field>
      </div>
      <ErrorText>{err}</ErrorText>
    </Sheet>
  );
}
