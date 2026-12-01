"use client";

import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, LogOut, Plus, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppBar, Button, Empty, ErrorText, Field, IconButton, inputCls, List, ListRow, Section, Sheet } from "@/components/ui";
import { errText, rpc, useAllSessions, useMemberships, useProfiles, usage } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import type { Membership, Profile } from "@/lib/types";

export default function Home({ me }: { me: Profile }) {
  const ms = useMemberships();
  const router = useRouter();
  const isTrainer = me.role === "trainer";
  const [sheet, setSheet] = useState<"create" | "join" | null>(null);

  // 회원은 PT가 하나면 바로 그 화면으로
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("list")) return;
    if (!isTrainer && ms.data?.length === 1) router.replace(`/m/${ms.data[0].id}`);
  }, [isTrainer, ms.data, router]);

  if (ms.isPending) return null;
  const list = ms.data ?? [];

  return (
    <div className="pb-10">
      <AppBar
        large
        title={isTrainer ? "회원 관리" : "내 PT"}
        right={
          <IconButton label="로그아웃" onClick={() => supabase.auth.signOut()}>
            <LogOut className="size-5" />
          </IconButton>
        }
      />
      <p className="-mt-1 text-[15px] text-mute">
        {me.name}님 · {isTrainer ? "트레이너" : "회원"}
      </p>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="secondary" size="md" onClick={() => setSheet("create")}>
          <Plus className="size-4" />
          {isTrainer ? "회원 추가" : "PT 만들기"}
        </Button>
        <Button variant="secondary" size="md" onClick={() => setSheet("join")}>
          <KeyRound className="size-4" />
          {isTrainer ? "코드로 합류" : "코드로 연결"}
        </Button>
      </div>

      <Section title={isTrainer ? `회원 ${list.length}명` : "PT"}>
        {list.length === 0 ? (
          <Empty
            icon={<UserRound className="size-10" strokeWidth={1.5} />}
            title={isTrainer ? "아직 회원이 없어요" : "아직 PT가 없어요"}
            sub={
              isTrainer
                ? "회원을 추가하면 초대 코드가 생겨요. 회원이 먼저 PT를 만들었다면 회원의 코드로 합류하세요."
                : "PT를 만들면 혼자서도 일정, 운동, 식단을 기록할 수 있어요. 트레이너에게 코드를 받았다면 코드로 연결하세요."
            }
          />
        ) : (
          <PtList list={list} isTrainer={isTrainer} />
        )}
      </Section>

      {sheet === "create" && <CreatePt asTrainer={isTrainer} onClose={() => setSheet(null)} />}
      {sheet === "join" && <RedeemCode isTrainer={isTrainer} onClose={() => setSheet(null)} />}
    </div>
  );
}

function PtList({ list, isTrainer }: { list: Membership[]; isTrainer: boolean }) {
  const all = useAllSessions();
  const profiles = useProfiles(list.flatMap((m) => [m.member_id, m.trainer_id]));
  return (
    <List>
      {list.map((m) => {
        const u = usage(m, (all.data ?? []).filter((s) => s.membership_id === m.id));
        const partnerId = isTrainer ? m.member_id : m.trainer_id;
        const partner = partnerId ? profiles.data?.[partnerId]?.name : null;
        const title = isTrainer ? m.member_label || partner || "회원" : `${m.trainer_label || partner || "내"} PT`;
        const sub = partnerId
          ? partner && partner !== title
            ? `${partner}님과 연결됨`
            : "연결됨"
          : isTrainer
            ? `초대 코드 ${m.invite_code} · 연결 대기`
            : "혼자 기록 중";
        return (
          <ListRow
            key={m.id}
            href={`/m/${m.id}`}
            chevron
            leading={
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-paper text-[15px] font-bold">
                {title.slice(0, 1)}
              </span>
            }
            title={title}
            sub={sub}
            trailing={
              <span className="tabular text-right">
                <span className="text-[17px] font-bold">{u.remaining}</span>
                <span className="text-[13px] text-mute">/{u.total}회</span>
              </span>
            }
          />
        );
      })}
    </List>
  );
}

function CreatePt({ asTrainer, onClose }: { asTrainer: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [total, setTotal] = useState("");
  const [usedBefore, setUsedBefore] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ok = (!asTrainer || label.trim()) && parseInt(total, 10) > 0;

  const save = async () => {
    setBusy(true);
    setErr("");
    const { data: u } = await supabase.auth.getUser();
    const uid = u.user!.id;
    const { data, error } = await supabase
      .from("memberships")
      .insert({
        created_by: uid,
        ...(asTrainer ? { trainer_id: uid, member_label: label.trim() } : { member_id: uid, trainer_label: label.trim() }),
        total_sessions: parseInt(total, 10),
        used_before: parseInt(usedBefore, 10) || 0,
      })
      .select("id")
      .single();
    setBusy(false);
    if (error) return setErr(errText(error, "만들지 못했어요."));
    await qc.invalidateQueries({ queryKey: ["memberships"] });
    router.push(`/m/${data.id}`);
  };

  return (
    <Sheet
      title={asTrainer ? "회원 추가" : "PT 만들기"}
      onClose={onClose}
      footer={
        <Button block disabled={busy || !ok} onClick={save}>
          {asTrainer ? "추가하고 초대 코드 만들기" : "만들기"}
        </Button>
      }
    >
      <div className="space-y-5">
        {!asTrainer && (
          <p className="text-[14px] leading-relaxed text-mute">
            트레이너 없이도 기록할 수 있어요. 나중에 트레이너를 초대하면 기록이 그대로 이어져요.
          </p>
        )}
        <Field label={asTrainer ? "회원 이름" : "트레이너 이름 (선택)"}>
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={asTrainer ? "예: 이다은" : "예: 김코치"} className={inputCls} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="등록 횟수">
            <input inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value.replace(/\D/g, "").slice(0, 4))} className={inputCls} placeholder="20" />
          </Field>
          <Field label="이미 받은 횟수">
            <input inputMode="numeric" value={usedBefore} onChange={(e) => setUsedBefore(e.target.value.replace(/\D/g, "").slice(0, 4))} className={inputCls} placeholder="0" />
          </Field>
        </div>
        <ErrorText>{err}</ErrorText>
      </div>
    </Sheet>
  );
}

function RedeemCode({ isTrainer, onClose }: { isTrainer: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const redeem = async () => {
    setBusy(true);
    setErr("");
    try {
      const id = await rpc("redeem_invite", { code });
      await qc.invalidateQueries({ queryKey: ["memberships"] });
      router.push(`/m/${id}`);
    } catch (e) {
      setErr(errText(e, "연결하지 못했어요."));
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={isTrainer ? "코드로 합류" : "코드로 연결"}
      onClose={onClose}
      footer={
        <Button block disabled={busy || code.length < 6} onClick={redeem}>
          연결
        </Button>
      }
    >
      <p className="mb-5 text-[14px] leading-relaxed text-mute">
        {isTrainer
          ? "회원이 앱에서 먼저 PT를 만들고 보내준 6자리 코드를 입력하세요."
          : "트레이너에게 받은 6자리 초대 코드를 입력하세요."}
      </p>
      <input
        value={code}
        autoFocus
        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 6))}
        className={`${inputCls} tabular h-14 text-center text-2xl font-bold tracking-[0.35em]`}
        placeholder="A1B2C3"
        aria-label="초대 코드"
      />
      <ErrorText>{err}</ErrorText>
    </Sheet>
  );
}
