"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { errText, rpc, useAllSessions, useMemberships, useProfiles, usage } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import type { Membership, Profile } from "@/lib/types";

export default function Home({ me }: { me: Profile }) {
  const ms = useMemberships();
  const router = useRouter();
  const isTrainer = me.role === "trainer";

  // 회원은 PT가 하나면 바로 그 화면으로
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("list")) return;
    if (!isTrainer && ms.data?.length === 1) router.replace(`/m/${ms.data[0].id}`);
  }, [isTrainer, ms.data, router]);

  if (ms.isPending) return null;

  return (
    <div className="space-y-8 pt-2">
      <header className="flex items-start justify-between">
        <div>
          <p className="text-sm text-mute">{isTrainer ? "트레이너" : "회원"}</p>
          <h1 className="text-2xl font-bold">{me.name}님</h1>
        </div>
        <button onClick={() => supabase.auth.signOut()} className="py-2 text-sm text-mute">
          로그아웃
        </button>
      </header>
      {isTrainer ? <TrainerHome /> : <MemberHome />}
    </div>
  );
}

function PtList({ list, isTrainer }: { list: Membership[]; isTrainer: boolean }) {
  const all = useAllSessions();
  const profiles = useProfiles(list.flatMap((m) => [m.member_id, m.trainer_id]));
  return (
    <ul className="space-y-2">
      {list.map((m) => {
        const u = usage(m, (all.data ?? []).filter((s) => s.membership_id === m.id));
        const partnerId = isTrainer ? m.member_id : m.trainer_id;
        const partner = partnerId ? profiles.data?.[partnerId]?.name : null;
        const title = isTrainer
          ? m.member_label || partner || "회원"
          : `${m.trainer_label || partner || "내"} PT`;
        return (
          <li key={m.id}>
            <Link href={`/m/${m.id}`} className="card flex items-center gap-3 px-4 py-4">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{title}</p>
                <p className="truncate text-sm text-mute">
                  {partnerId ? (partner && partner !== title ? `${partner}님과 연결됨` : "연결됨") : isTrainer ? `초대 코드 ${m.invite_code} · 연결 대기` : "혼자 기록 중"}
                </p>
              </div>
              <div className="tabular text-right">
                <p className="text-xl font-bold">{u.remaining}</p>
                <p className="text-xs text-mute">/ {u.total}회 남음</p>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function TrainerHome() {
  const ms = useMemberships();
  const [mode, setMode] = useState<"none" | "add" | "join">("none");

  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">회원</h2>
        <div className="flex gap-3 text-sm font-semibold">
          <button onClick={() => setMode(mode === "join" ? "none" : "join")} className="text-mute">
            코드로 합류
          </button>
          <button onClick={() => setMode(mode === "add" ? "none" : "add")} className="text-accent">
            + 회원 추가
          </button>
        </div>
      </div>
      {mode === "add" && <CreatePt asTrainer onDone={() => setMode("none")} />}
      {mode === "join" && (
        <RedeemCode
          title="회원이 보낸 코드로 합류"
          hint="회원이 앱에서 먼저 PT를 만들고 초대 코드를 보냈다면 여기에 입력하세요."
        />
      )}
      {ms.data?.length === 0 && mode === "none" && (
        <div className="rounded-2xl border border-dashed border-line p-5 text-sm leading-relaxed text-mute">
          회원을 추가하면 초대 코드가 생겨요. 회원에게 코드를 보내 주세요. 회원이 먼저 PT를 만들었다면
          &lsquo;코드로 합류&rsquo;를 눌러 회원의 코드를 입력하면 돼요.
        </div>
      )}
      <PtList list={ms.data ?? []} isTrainer />
    </section>
  );
}

function MemberHome() {
  const ms = useMemberships();
  const [mode, setMode] = useState<"none" | "create" | "join">(ms.data?.length ? "none" : "create");

  return (
    <>
      {(ms.data?.length ?? 0) > 0 && <PtList list={ms.data!} isTrainer={false} />}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => setMode("create")}
          className={`h-11 rounded-lg border text-sm font-semibold ${mode === "create" ? "border-ink bg-ink text-white" : "border-line bg-white"}`}
        >
          내 PT 만들기
        </button>
        <button
          onClick={() => setMode("join")}
          className={`h-11 rounded-lg border text-sm font-semibold ${mode === "join" ? "border-ink bg-ink text-white" : "border-line bg-white"}`}
        >
          초대 코드로 연결
        </button>
      </div>
      {mode === "create" && <CreatePt onDone={() => setMode("none")} />}
      {mode === "join" && (
        <RedeemCode title="트레이너와 연결하기" hint="트레이너에게 받은 6자리 초대 코드를 입력하세요." />
      )}
    </>
  );
}

function CreatePt({ asTrainer, onDone }: { asTrainer?: boolean; onDone: () => void }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [total, setTotal] = useState("");
  const [usedBefore, setUsedBefore] = useState("0");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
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
    onDone();
    if (!asTrainer) router.push(`/m/${data.id}`);
  };

  return (
    <form onSubmit={save} className="card mb-3 space-y-3 p-4">
      {!asTrainer && (
        <p className="text-sm leading-relaxed text-mute">
          트레이너 없이도 일정, 운동, 식단을 기록할 수 있어요. 나중에 트레이너를 초대하면 기록이 그대로 이어져요.
        </p>
      )}
      <label className="block text-sm">
        <span className="mb-1 block font-medium">{asTrainer ? "회원 이름" : "트레이너 이름 (선택)"}</span>
        <input
          required={asTrainer}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={asTrainer ? "예: 이다은" : "예: 김코치"}
          className="input"
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">등록 횟수</span>
          <input
            required
            inputMode="numeric"
            value={total}
            onChange={(e) => setTotal(e.target.value.replace(/\D/g, ""))}
            className="input"
            placeholder="20"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">이미 받은 횟수</span>
          <input
            inputMode="numeric"
            value={usedBefore}
            onChange={(e) => setUsedBefore(e.target.value.replace(/\D/g, ""))}
            className="input"
          />
        </label>
      </div>
      <button disabled={busy || (asTrainer && !label.trim()) || !(parseInt(total, 10) > 0)} className="btn-pri w-full">
        {asTrainer ? "추가하고 초대 코드 만들기" : "시작하기"}
      </button>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </form>
  );
}

function RedeemCode({ title, hint }: { title: string; hint: string }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const redeem = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const id = await rpc("redeem_invite", { code });
      await qc.invalidateQueries({ queryKey: ["memberships"] });
      router.push(`/m/${id}`);
    } catch (e) {
      setErr(errText(e, "연결하지 못했어요."));
    }
    setBusy(false);
  };

  return (
    <form onSubmit={redeem} className="card mb-3 space-y-3 p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="text-sm text-mute">{hint}</p>
      <input
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 6))}
        className="input tabular text-center text-xl tracking-[0.3em]"
        placeholder="A1B2C3"
        aria-label="초대 코드"
      />
      <button disabled={busy || code.length < 6} className="btn-pri w-full">
        연결
      </button>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </form>
  );
}
