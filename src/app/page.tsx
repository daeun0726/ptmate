"use client";

import Home from "@/components/Home";
import Login from "@/components/Login";
import ProfileSetup from "@/components/ProfileSetup";
import { useAuth, useMe } from "@/components/Providers";
import { configured } from "@/lib/supabase";

export default function Page() {
  const { session, loading } = useAuth();
  const me = useMe();

  if (!configured)
    return (
      <p className="pt-20 text-center text-sm text-mute">
        Supabase 환경변수(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY)가 설정되지 않았어요.
      </p>
    );
  if (loading) return null;
  if (!session) return <Login />;
  if (me.isPending) return null;
  if (me.error)
    return <p className="pt-20 text-center text-sm text-red-600">프로필을 불러오지 못했어요.</p>;
  if (!me.data) return <ProfileSetup />;
  return <Home me={me.data} />;
}
