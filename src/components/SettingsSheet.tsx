"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { errText, notify, rpc } from "@/lib/queries";
import { disablePush, enablePush, pushState, type PushState } from "@/lib/push";
import { supabase } from "@/lib/supabase";
import type { Membership, Profile } from "@/lib/types";

type Usage = { total: number; used: number; remaining: number; booked: number; charged: number };

export default function SettingsSheet({
  membership: m,
  me,
  isTrainer,
  usage: u,
  onClose,
}: {
  membership: Membership;
  me: Profile;
  isTrainer: boolean;
  usage: Usage;
  onClose: () => void;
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
    <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label="PT 정보와 설정"
        className="mx-auto max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-6 pb-[max(env(safe-area-inset-bottom),1.5rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-bold">PT 정보</h2>
          <button onClick={onClose} className="px-2 text-2xl leading-none text-mute" aria-label="닫기">
            ×
          </button>
        </div>

        <div className="space-y-6">
          {/* 횟수 */}
          <section className="card p-4">
            <div className="tabular grid grid-cols-3 text-center">
              <div>
                <p className="text-2xl font-bold">{u.remaining}</p>
                <p className="text-xs text-mute">남음</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{u.used}</p>
                <p className="text-xs text-mute">사용</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{u.booked}</p>
                <p className="text-xs text-mute">예약됨</p>
              </div>
            </div>
            <p className="mt-3 text-center text-xs text-mute">
              총 {u.total}회 · 사용 = 앱 이전 {m.used_before}회 + 진행 {u.used - m.used_before - u.charged}회
              {u.charged > 0 ? ` + 늦은 취소 ${u.charged}회` : ""}
            </p>
            <div className="mt-4 flex gap-2">
              <input
                inputMode="numeric"
                value={add}
                onChange={(e) => setAdd(e.target.value.replace(/\D/g, "").slice(0, 3))}
                placeholder="추가할 횟수"
                className="input"
                aria-label="재등록 횟수"
              />
              <button onClick={renew} disabled={busy || !add} className="btn-pri shrink-0">
                재등록
              </button>
            </div>
          </section>

          {/* 상대 초대 */}
          {!partnerId && (
            <section className="card space-y-2 p-4">
              <h3 className="font-bold">{isTrainer ? "회원 초대" : "트레이너 초대"}</h3>
              <p className="text-sm leading-relaxed text-mute">
                {isTrainer
                  ? "회원이 앱에서 '초대 코드로 연결'을 누르고 이 코드를 입력하면 연결돼요."
                  : "트레이너가 트레이너로 가입한 뒤 '코드로 합류'에 이 코드를 입력하면, 지금까지의 기록을 함께 보게 돼요."}
              </p>
              <div className="flex items-center gap-2">
                <p className="tabular flex-1 rounded-xl bg-paper py-3 text-center text-2xl font-bold tracking-[0.3em]">
                  {m.invite_code}
                </p>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(m.invite_code);
                      setCopied(true);
                    } catch {
                      setCopied(false);
                    }
                  }}
                  className="btn shrink-0"
                >
                  {copied ? "복사됨" : "복사"}
                </button>
              </div>
            </section>
          )}

          {/* 기본 정보 */}
          <section className="space-y-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">{isTrainer ? "회원 이름" : "트레이너 이름"}</span>
              <input value={label} onChange={(e) => setLabel(e.target.value)} className="input" />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">앱 쓰기 전에 받은 횟수</span>
              <input
                inputMode="numeric"
                value={usedBefore}
                onChange={(e) => setUsedBefore(e.target.value.replace(/\D/g, ""))}
                className="input"
              />
            </label>
          </section>

          {/* 취소 규칙 */}
          {m.trainer_id && (
            <section className="space-y-3">
              <h3 className="font-bold">취소 규칙</h3>
              <p className="text-sm leading-relaxed text-mute">
                확정된 일정을 취소하려면 상대의 승인이 필요해요.
                {charge
                  ? ` 회원이 시작 ${hours}시간 이내에 취소하면, 승인될 때 1회가 차감돼요.`
                  : " 늦은 취소도 차감하지 않아요."}
              </p>
              {canEditPolicy ? (
                <>
                  <label className="flex items-center justify-between rounded-lg bg-paper px-4 py-3 text-sm">
                    <span>늦은 취소 시 1회 차감</span>
                    <input
                      type="checkbox"
                      checked={charge}
                      onChange={(e) => setCharge(e.target.checked)}
                      className="size-5 accent-[var(--color-accent)]"
                    />
                  </label>
                  {charge && (
                    <label className="flex items-center justify-between rounded-lg bg-paper px-4 py-3 text-sm">
                      <span>기준 시간</span>
                      <select
                        value={hours}
                        onChange={(e) => setHours(Number(e.target.value))}
                        className="rounded-md border border-line bg-white px-2 py-1"
                      >
                        {[3, 6, 12, 24, 48].map((h) => (
                          <option key={h} value={h}>
                            시작 {h}시간 전
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              ) : (
                <p className="text-xs text-mute">규칙은 트레이너가 정해요.</p>
              )}
            </section>
          )}

          <PushToggle me={me} />

          <button onClick={save} disabled={busy} className="btn-pri w-full">
            저장
          </button>
          {msg && <p className="text-center text-sm">{msg}</p>}

          {!partnerId && m.created_by === me.id && (
            <div className="pt-2 text-center">
              {confirmDelete ? (
                <div className="space-y-2 rounded-lg border border-line p-4 text-sm">
                  <p>이 PT와 모든 기록(일정, 운동, 식단)을 삭제할까요? 되돌릴 수 없어요.</p>
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmDelete(false)} className="btn flex-1">
                      취소
                    </button>
                    <button onClick={remove} className="h-12 flex-1 rounded-xl bg-red-600 font-semibold text-white">
                      삭제
                    </button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setConfirmDelete(true)} className="text-sm text-red-600">
                  PT 삭제
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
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
    off: "일정 제안, 확정, 취소, 메시지, 코멘트가 오면 알려 드려요.",
    on: "알림을 받고 있어요.",
  };

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-bold">알림</h3>
        {(state === "off" || state === "on") && (
          <button
            onClick={async () => {
              setErr("");
              try {
                if (state === "on") await disablePush();
                else await enablePush(me.id);
                setState(await pushState());
              } catch (e) {
                setErr(errText(e, "알림을 켜지 못했어요."));
              }
            }}
            className={`h-9 rounded-lg px-3 text-sm font-semibold ${state === "on" ? "border border-line bg-white" : "bg-ink text-white"}`}
          >
            {state === "on" ? "끄기" : "알림 켜기"}
          </button>
        )}
      </div>
      <p className="text-sm text-mute">{desc[state]}</p>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </section>
  );
}
