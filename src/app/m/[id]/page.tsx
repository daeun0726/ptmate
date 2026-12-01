"use client";

import { CalendarDays, Dumbbell, MessageCircle, Settings, Utensils } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Chat from "@/components/Chat";
import Meals from "@/components/Meals";
import Schedule from "@/components/Schedule";
import SettingsSheet from "@/components/SettingsSheet";
import Workouts from "@/components/Workouts";
import { useAuth, useMe } from "@/components/Providers";
import { AppBar, IconButton, TabBar } from "@/components/ui";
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
      <p className="pt-24 text-center">
        <Link href="/" className="font-semibold underline">로그인하러 가기</Link>
      </p>
    );
  if (!m.data)
    return (
      <p className="pt-24 text-center text-sm text-mute">
        볼 수 없는 PT예요. <Link href="/?list" className="font-semibold text-ink underline">홈으로</Link>
      </p>
    );

  const ms = m.data;
  const isTrainer = ms.trainer_id === me.data.id;
  const partnerId = isTrainer ? ms.member_id : ms.trainer_id;
  const partner = partnerId ? profiles.data?.[partnerId] : null;
  const solo = !partnerId;
  const u = usage(ms, sessions.data ?? []);
  const names = Object.fromEntries(Object.values(profiles.data ?? {}).map((p) => [p.id, p.name]));
  const title = isTrainer ? ms.member_label || partner?.name || "회원" : `${ms.trainer_label || partner?.name || "내"} PT`;

  const tabs = [
    { key: "schedule" as const, label: "일정", icon: CalendarDays },
    { key: "workout" as const, label: "운동", icon: Dumbbell },
    { key: "meals" as const, label: "식단", icon: Utensils },
    ...(solo ? [] : [{ key: "chat" as const, label: "대화", icon: MessageCircle }]),
  ];
  const current: Tab = solo && tab === "chat" ? "schedule" : tab;

  return (
    <div className="pb-[calc(58px+env(safe-area-inset-bottom)+88px)]">
      <AppBar
        title={title}
        back="/?list"
        right={
          <IconButton label="PT 정보와 설정" onClick={() => setSettings(true)}>
            <Settings className="size-[22px]" />
          </IconButton>
        }
      />

      {current === "schedule" && (
        <Schedule membership={ms} me={me.data} isTrainer={isTrainer} solo={solo} names={names} usage={u} onOpenSettings={() => setSettings(true)} />
      )}
      {current === "workout" && <Workouts mid={id} me={me.data} isTrainer={isTrainer} names={names} />}
      {current === "meals" && <Meals mid={id} me={me.data} isTrainer={isTrainer} names={names} />}
      {current === "chat" && <Chat mid={id} me={me.data} names={names} />}

      {settings && <SettingsSheet membership={ms} me={me.data} isTrainer={isTrainer} usage={u} onClose={() => setSettings(false)} />}

      <TabBar
        tabs={tabs}
        value={current}
        onChange={(k) => {
          setTab(k);
          window.scrollTo(0, 0);
        }}
      />
    </div>
  );
}
