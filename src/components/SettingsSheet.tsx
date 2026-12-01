"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Divider, ErrorText, Field, inputCls, Section, Sheet } from "@/components/ui";
import { errText, notify, rpc } from "@/lib/queries";
import { disablePush, enablePush, pushState, type PushState } from "@/lib/push";
import { supabase } from "@/lib/supabase";
import type { Membership, Profile } from "@/lib/types";

type Usage = { total: number; used: number; remaining: number; booked: number; charged: number };

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors ${on ? "bg-ink" : "bg-[#d4d4d8]"}`}>
      <span className={`absolute top-[3px] size-6 rounded-full bg-white shadow transition-[left] ${on ? "left-[23px]" : "left-[3px]"}`} />
    </button>
  );
}

export default function SettingsSheet({ membership: m, me, isTrainer, usage: u, onClose }: {
  membership: Membership; me: Profile; isTrainer: boolean; usage: Usage; onClose: () => void;
}) {
  const qc = useQueryClient();
  const router = useRouter();
  const partnerId = isTrainer ? m.member_id : m.trainer_id;
  const canEditPolicy = !m.trainer_id || isTrainer;
  const [add, setAdd] = useState("");
  const [label, setLabel] = useState(isTrainer ? m.member_label : m.trainer_label);
  const [usedBefore, setUsedBefore] = useState(String(m.used_before));
  const [hours, setHours] = useState(m.late_cancel_hours);
  const [charge, setCharge] = useState(m.late_cancel_charge);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["membership", m.id] });
    qc.invalidateQueries({ queryKey: ["memberships"] });
  };

  const renew = async () => {
    const n = parseInt(add, 10);
    if (!(n > 0)) return;
    setBusy(true);
    try {
      await rpc("add_sessions", { mid: m.id, n });
      if (partnerId) notify(m.id, `${n}회 재등록했어요`, "schedule");
      setAdd("");
      setMsg(`${n}회를 추가했어요.`);
      refresh();
    } catch (e) {
      setMsg(errText(e));
    }
    setBusy(false);
  };

  const save = async () => {
    setBusy(true);
    const patch: Partial<Membership> = {
      used_before: Math.max(parseInt(usedBefore, 10) || 0, 0),
      ...(isTrainer ? { member_label: label.trim() } : { trainer_label: label.trim() }),
      ...(canEditPolicy ? { late_cancel_hours: hours, late_cancel_charge: charge } : {}),
    };
    const { error } = await supabase.from("memberships").update(patch).eq("id", m.id);
    setBusy(false);
    if (error) return setMsg(errText(error, "저장하지 못했어요."));
    refresh();
    onClose();
  };

  const remove = async () => {
    const { error } = await supabase.from("memberships").delete().eq("id", m.id);
    if (error) return setMsg(errText(error, "삭제하지 못했어요."));
    await qc.invalidateQueries({ queryKey: ["memberships"] });
    router.replace("/?list");
  };

  return (
    <Sheet title="PT 정보" onClose={onClose} full footer={<Button block disabled={busy} onClick={save}>저장</Button>}>
      {/* 횟수 */}
      <div className="tabular grid grid-cols-3 rounded-xl bg-paper py-4 text-center">
        {[["남음", u.remaining], ["사용", u.used], ["예약", u.booked]].map(([k, v]) => (
          <div key={k as string}>
            <p className="text-[22px] font-bold">{v}</p>
            <p className="text-[12px] text-mute">{k}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-center text-[12px] text-mute">
        총 {u.total}회 · 앱 이전 {m.used_before}회 + 진행 {u.used - m.used_before - u.charged}회{u.charged > 0 ? ` + 늦은 취소 ${u.charged}회` : ""}
      </p>

      <Section title="재등록">
        <div className="flex gap-2">
          <input inputMode="numeric" value={add} onChange={(e) => setAdd(e.target.value.replace(/\D/g, "").slice(0, 3))}
            placeholder="추가할 횟수" className={inputCls} aria-label="재등록 횟수" />
          <Button size="md" className="h-12" onClick={renew} disabled={busy || !add}>추가</Button>
        </div>
        {msg && <p className="mt-2 text-[13px]">{msg}</p>}
      </Section>

      {!partnerId && (
        <>
          <Divider />
          <Section title={isTrainer ? "회원 초대" : "트레이너 초대"}>
            <p className="mb-3 text-[13px] leading-relaxed text-mute">
              {isTrainer
                ? "회원이 앱에서 '코드로 연결'을 누르고 이 코드를 입력하면 연결돼요."
                : "트레이너가 트레이너로 가입한 뒤 '코드로 합류'에 이 코드를 입력하면 지금까지의 기록을 함께 보게 돼요."}
            </p>
            <div className="flex items-center gap-2">
              <p className="tabular flex h-14 flex-1 items-center justify-center rounded-lg border border-line text-[24px] font-bold tracking-[0.3em]">{m.invite_code}</p>
              <Button variant="secondary" className="h-14" onClick={async () => {
                try { await navigator.clipboard.writeText(m.invite_code); setCopied(true); } catch { setCopied(false); }
              }}>
                <Copy className="size-4" />{copied ? "복사됨" : "복사"}
              </Button>
            </div>
          </Section>
        </>
      )}

      <Divider />
      <Section title="기본 정보">
        <div className="space-y-4">
          <Field label={isTrainer ? "회원 이름" : "트레이너 이름"}><input value={label} onChange={(e) => setLabel(e.target.value)} className={inputCls} /></Field>
          <Field label="앱 쓰기 전에 받은 횟수">
            <input inputMode="numeric" value={usedBefore} onChange={(e) => setUsedBefore(e.target.value.replace(/\D/g, ""))} className={inputCls} />
          </Field>
        </div>
      </Section>

      {m.trainer_id && (
        <>
          <Divider />
          <Section title="취소 규칙">
            <p className="mb-3 text-[13px] leading-relaxed text-mute">
              확정된 일정을 취소하려면 상대의 승인이 필요해요.
              {charge ? ` 회원이 시작 ${hours}시간 이내에 취소하면 승인될 때 1회가 차감돼요.` : " 늦은 취소도 차감하지 않아요."}
            </p>
            {canEditPolicy ? (
              <div className="divide-y divide-line">
                <div className="flex items-center justify-between py-3">
                  <span className="text-[15px]">늦은 취소 시 1회 차감</span>
                  <Toggle on={charge} onChange={setCharge} label="늦은 취소 시 1회 차감" />
                </div>
                {charge && (
                  <div className="flex items-center justify-between py-3">
                    <span className="text-[15px]">기준 시간</span>
                    <select value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label="기준 시간"
                      className="h-10 rounded-lg bg-paper px-3 text-[15px] font-medium outline-none">
                      {[3, 6, 12, 24, 48].map((h) => <option key={h} value={h}>시작 {h}시간 전</option>)}
                    </select>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[13px] text-mute">규칙은 트레이너가 정해요.</p>
            )}
          </Section>
        </>
      )}

      <Divider />
      <PushToggle me={me} />

      <Divider />
      <PasswordSection />

      {!partnerId && m.created_by === me.id && (
        <>
          <Divider />
          <Section>
            {confirmDelete ? (
              <div className="space-y-3">
                <p className="text-[14px] leading-relaxed">이 PT와 모든 기록(일정, 운동, 식단)을 삭제할까요? 되돌릴 수 없어요.</p>
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => setConfirmDelete(false)}>취소</Button>
                  <Button variant="danger" className="flex-1" onClick={remove}>삭제</Button>
                </div>
              </div>
            ) : (
              <button onClick={() => setConfirmDelete(true)} className="text-[14px] font-medium text-[#e5484d]">PT 삭제</button>
            )}
          </Section>
        </>
      )}
    </Sheet>
  );
}

function PushToggle({ me }: { me: Profile }) {
  const [state, setState] = useState<PushState | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    pushState().then(setState);
  }, []);
  if (!state) return null;
  const desc: Record<PushState, string> = {
    unsupported: "이 브라우저는 푸시 알림을 지원하지 않아요.",
    "needs-install": "아이폰은 Safari 공유 버튼 → '홈 화면에 추가'로 설치한 앱에서 알림을 켤 수 있어요.",
    unconfigured: "알림 서버가 아직 설정되지 않았어요.",
    denied: "알림이 차단돼 있어요. 기기 설정에서 이 사이트의 알림을 허용해 주세요.",
    off: "일정 제안, 확정, 취소, 메시지, 코멘트를 알려 드려요.",
    on: "일정 제안, 확정, 취소, 메시지, 코멘트를 알려 드려요.",
  };
  const can = state === "on" || state === "off";
  return (
    <Section>
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[17px] font-bold">알림</p>
          <p className="mt-1 text-[13px] leading-relaxed text-mute">{desc[state]}</p>
        </div>
        {can && (
          <Toggle on={state === "on"} label="알림" onChange={async () => {
            setErr("");
            try {
              if (state === "on") await disablePush();
              else await enablePush(me.id);
              setState(await pushState());
            } catch (e) {
              setErr(errText(e, "알림을 켜지 못했어요."));
            }
          }} />
        )}
      </div>
      <ErrorText>{err}</ErrorText>
    </Section>
  );
}

/** 메일 링크로 가입했던 사람도 여기서 비밀번호를 정하면 다음부터 비밀번호로 로그인할 수 있다 */
function PasswordSection() {
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Section title="비밀번호">
      <p className="mb-3 text-[13px] leading-relaxed text-mute">다음 로그인 때 쓸 비밀번호를 정하거나 바꿔요.</p>
      <div className="flex gap-2">
        <input type="password" autoComplete="new-password" minLength={6} value={pw} onChange={(e) => setPw(e.target.value)}
          placeholder="새 비밀번호 (6자 이상)" className={inputCls} aria-label="새 비밀번호" />
        <Button size="md" className="h-12" disabled={busy || pw.length < 6} onClick={async () => {
          setBusy(true);
          const { error } = await supabase.auth.updateUser({ password: pw });
          setBusy(false);
          setMsg(error ? "바꾸지 못했어요. 다시 시도해 주세요." : "비밀번호를 저장했어요.");
          if (!error) setPw("");
        }}>저장</Button>
      </div>
      {msg && <p className="mt-2 text-[13px]">{msg}</p>}
    </Section>
  );
}
