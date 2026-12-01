"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Chat from "@/components/Chat";
import Meals from "@/components/Meals";
import Schedule from "@/components/Schedule";
import SettingsSheet from "@/components/SettingsSheet";
import Workouts from "@/components/Workouts";
import { useAuth, useMe } from "@/components/Providers";
import { useMembership, useProfiles, useRealtime, useSessions, usage } from "@/lib/queries";

type Tab = "schedule" | "workout" | "meals" | "chat";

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
  const [settings, setSettings] = useState(false);
  useRealtime(id, m.data?.trainer_id);

  // 알림을 눌러 들어오면 ?tab= 으로 해당 탭을 연다
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (t && ["schedule", "workout", "meals", "chat"].includes(t)) setTab(t);
  }, []);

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
        볼 수 없는 PT예요. <Link href="/?list" className="text-accent">홈으로</Link>
      </p>
    );

  const ms = m.data;
  const isTrainer = ms.trainer_id === me.data.id;
  const partnerId = isTrainer ? ms.member_id : ms.trainer_id;
  const partner = partnerId ? profiles.data?.[partnerId] : null;
  const solo = !partnerId;
  const u = usage(ms, sessions.data ?? []);
  const names = Object.fromEntries(Object.values(profiles.data ?? {}).map((p) => [p.id, p.name]));
  const title = isTrainer
    ? ms.member_label || partner?.name || "회원"
    : `${ms.trainer_label || partner?.name || "내"} PT`;

  const tabs: [Tab, string][] = [
    ["schedule", "일정"],
    ["workout", "운동"],
    ["meals", "식단"],
    ...(solo ? [] : ([["chat", "대화"]] as [Tab, string][])),
  ];
  const current = solo && tab === "chat" ? "schedule" : tab;

  return (
    <div className="pb-20">
      <header className="sticky top-0 z-10 -mx-5 border-b border-line bg-white/95 px-5 pt-1 pb-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <Link href="/?list" className="text-sm text-mute">
              ← {isTrainer ? "회원 목록" : "홈"}
            </Link>
            <h1 className="truncate text-xl font-bold">{title}</h1>
          </div>
          <button
            onClick={() => setSettings(true)}
            className="tabular shrink-0 rounded-lg bg-ink px-3 py-1.5 text-right text-white"
            aria-label="PT 정보와 설정"
          >
            <span className="text-lg font-bold">{u.remaining}</span>
            <span className="text-xs opacity-70"> / {u.total}회</span>
            <span className="block text-[10px] opacity-60">설정 ›</span>
          </button>
        </div>
        {solo && (
          <button
            onClick={() => setSettings(true)}
            className="mt-2 w-full rounded-lg bg-paper px-3 py-2 text-left text-sm"
          >
            {isTrainer ? (
              <>
                아직 회원이 연결되지 않았어요. 초대 코드 <b className="tabular">{ms.invite_code}</b>를 보내 주세요.
              </>
            ) : (
              <>
                혼자 기록 중이에요. <b>트레이너 초대하기 ›</b>
              </>
            )}
          </button>
        )}
        {u.remaining <= 2 && (
          <p className="mt-2 rounded-lg bg-paper px-3 py-2 text-sm font-medium">
            {u.remaining === 0 ? "등록한 횟수를 다 썼어요." : `${u.remaining}회 남았어요.`} 설정에서 재등록할 수 있어요.
          </p>
        )}
      </header>

      {current === "schedule" && (
        <Schedule membership={ms} me={me.data} isTrainer={isTrainer} solo={solo} names={names} />
      )}
      {current === "workout" && <Workouts mid={id} me={me.data} isTrainer={isTrainer} names={names} />}
      {current === "meals" && <Meals mid={id} me={me.data} isTrainer={isTrainer} names={names} />}
      {current === "chat" && <Chat mid={id} me={me.data} names={names} />}

      {settings && (
        <SettingsSheet membership={ms} me={me.data} isTrainer={isTrainer} usage={u} onClose={() => setSettings(false)} />
      )}

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <ul className="mx-auto flex max-w-md">
          {tabs.map(([k, label]) => (
            <li key={k} className="flex-1">
              <button
                onClick={() => {
                  setTab(k);
                  window.scrollTo(0, 0);
                }}
                aria-current={current === k ? "page" : undefined}
                className={`h-14 w-full text-sm font-semibold ${current === k ? "text-accent" : "text-mute"}`}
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
