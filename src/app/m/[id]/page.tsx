"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useState } from "react";
import Chat from "@/components/Chat";
import Meals from "@/components/Meals";
import Schedule from "@/components/Schedule";
import { useAuth, useMe } from "@/components/Providers";
import { useMembership, useProfiles, useRealtime, useSessions, usage } from "@/lib/queries";

type Tab = "schedule" | "chat" | "meals";
const TABS: [Tab, string][] = [
  ["schedule", "일정"],
  ["chat", "대화"],
  ["meals", "식단"],
];

export default function MembershipPage() {
  return (
    <Suspense fallback={null}>
      <MembershipView />
    </Suspense>
  );
}

function MembershipView() {
  const { id } = useParams<{ id: string }>();
  const { session, loading } = useAuth();
  const me = useMe();
  const m = useMembership(id);
  const sessions = useSessions(id);
  const profiles = useProfiles([m.data?.trainer_id, m.data?.member_id]);
  const [tab, setTab] = useState<Tab>("schedule");
  useRealtime(id);

  if (loading || me.isPending || m.isPending) return null;
  if (!session || !me.data)
    return (
      <p className="pt-20 text-center">
        <Link href="/" className="text-accent">로그인하러 가기</Link>
      </p>
    );
  if (!m.data)
    return (
      <p className="pt-20 text-center text-sm text-mute">
        볼 수 없는 PT예요. <Link href="/" className="text-accent">홈으로</Link>
      </p>
    );

  const ms = m.data;
  const isTrainer = ms.trainer_id === me.data.id;
  const partnerId = isTrainer ? ms.member_id : ms.trainer_id;
  const partner = partnerId ? profiles.data?.[partnerId] : null;
  const u = usage(ms, sessions.data ?? []);
  const names = Object.fromEntries(Object.values(profiles.data ?? {}).map((p) => [p.id, p.name]));

  return (
    <div className="pb-20">
      <header className="sticky top-0 z-10 -mx-5 bg-paper/95 px-5 pt-1 pb-3 backdrop-blur">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            {isTrainer && (
              <Link href="/" className="text-sm text-mute">
                ← 회원 목록
              </Link>
            )}
            <h1 className="truncate text-xl font-bold">
              {isTrainer ? ms.member_label : `${partner?.name ?? "트레이너"} 트레이너`}
            </h1>
          </div>
          <div className="tabular rounded-xl bg-ink px-3 py-1.5 text-right text-paper">
            <span className="text-lg font-bold">{u.remaining}</span>
            <span className="text-xs opacity-70"> / {u.total}회</span>
          </div>
        </div>
        {isTrainer && !ms.member_id && (
          <p className="mt-2 rounded-xl bg-accent-soft px-3 py-2 text-sm">
            아직 회원이 연결되지 않았어요. 초대 코드 <b className="tabular">{ms.invite_code}</b>를 보내 주세요.
          </p>
        )}
      </header>

      {tab === "schedule" && <Schedule membership={ms} me={me.data} isTrainer={isTrainer} names={names} />}
      {tab === "chat" && <Chat mid={id} me={me.data} names={names} />}
      {tab === "meals" && <Meals mid={id} me={me.data} isTrainer={isTrainer} names={names} />}

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <ul className="mx-auto flex max-w-md">
          {TABS.map(([k, label]) => (
            <li key={k} className="flex-1">
              <button
                onClick={() => {
                  setTab(k);
                  window.scrollTo(0, 0);
                }}
                className={`h-14 w-full text-sm font-semibold ${tab === k ? "text-accent" : "text-mute"}`}
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
