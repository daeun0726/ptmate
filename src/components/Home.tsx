"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMemberships, useProfiles, useUsedCounts, usage } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import type { Profile } from "@/lib/types";

export default function Home({ me }: { me: Profile }) {
  const ms = useMemberships();
  const router = useRouter();
  const isTrainer = me.role === "trainer";

  // 회원은 연결이 하나면 바로 그 화면으로
  useEffect(() => {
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

function TrainerHome() {
  const ms = useMemberships();
  const used = useUsedCounts();
  const profiles = useProfiles((ms.data ?? []).map((m) => m.member_id));
  const [adding, setAdding] = useState(false);

  return (
    <>
      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-bold">회원</h2>
          <button onClick={() => setAdding((v) => !v)} className="text-sm font-semibold text-accent">
            {adding ? "닫기" : "+ 회원 추가"}
          </button>
        </div>
        {adding && <AddMember onDone={() => setAdding(false)} />}
        {ms.data?.length === 0 && !adding && (
          <div className="rounded-2xl border border-dashed border-line p-5 text-sm text-mute">
            회원을 추가하면 초대 코드가 생겨요. 회원에게 코드를 보내 주세요.
          </div>
        )}
        <ul className="space-y-2">
          {ms.data?.map((m) => {
            const u = usage(m, used.data?.[m.id] ?? 0);
            const p = m.member_id ? profiles.data?.[m.member_id] : null;
            return (
              <li key={m.id}>
                <Link href={`/m/${m.id}`} className="card flex items-center gap-3 px-4 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{m.member_label}</p>
                    <p className="text-sm text-mute">
                      {m.member_id ? `${p?.name ?? "연결됨"} · 연결됨` : `초대 코드 ${m.invite_code} · 연결 대기`}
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
      </section>
    </>
  );
}

function AddMember({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [label, setLabel] = useState("");
  const [total, setTotal] = useState("");
  const [usedBefore, setUsedBefore] = useState("0");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("memberships").insert({
      trainer_id: u.user!.id,
      member_label: label.trim(),
      total_sessions: parseInt(total, 10),
      used_before: parseInt(usedBefore, 10) || 0,
    });
    setBusy(false);
    if (error) return setErr("추가하지 못했어요.");
    qc.invalidateQueries({ queryKey: ["memberships"] });
    onDone();
  };

  return (
    <form onSubmit={save} className="card mb-3 space-y-3 p-4">
      <input required value={label} onChange={(e) => setLabel(e.target.value)} placeholder="회원 이름" className="input" />
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">등록 횟수</span>
          <input required inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value.replace(/\D/g, ""))} className="input" placeholder="20" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">이미 진행한 횟수</span>
          <input inputMode="numeric" value={usedBefore} onChange={(e) => setUsedBefore(e.target.value.replace(/\D/g, ""))} className="input" />
        </label>
      </div>
      <button disabled={busy || !label.trim() || !(parseInt(total, 10) > 0)} className="btn-pri w-full">
        추가하고 초대 코드 만들기
      </button>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </form>
  );
}

function MemberHome() {
  const ms = useMemberships();
  const qc = useQueryClient();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const redeem = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const { data, error } = await supabase.rpc("redeem_invite", { code });
    setBusy(false);
    if (error) return setErr("유효하지 않거나 이미 사용된 코드예요.");
    await qc.invalidateQueries({ queryKey: ["memberships"] });
    router.push(`/m/${data}`);
  };

  return (
    <>
      {(ms.data?.length ?? 0) > 1 && (
        <ul className="space-y-2">
          {ms.data!.map((m) => (
            <li key={m.id}>
              <Link href={`/m/${m.id}`} className="card block px-4 py-4 font-semibold">
                {m.member_label} PT
              </Link>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={redeem} className="card space-y-3 p-5">
        <h2 className="text-lg font-bold">트레이너와 연결하기</h2>
        <p className="text-sm text-mute">트레이너에게 받은 6자리 초대 코드를 입력하세요.</p>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))}
          className="input tabular text-center text-xl tracking-[0.3em]"
          placeholder="A1B2C3"
        />
        <button disabled={busy || code.length < 6} className="btn-pri w-full">
          연결
        </button>
        {err && <p className="text-sm text-red-600">{err}</p>}
      </form>
    </>
  );
}
