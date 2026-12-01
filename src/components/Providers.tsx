"use client";

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Profile } from "@/lib/types";

type AuthState = { session: Session | null; loading: boolean };
const AuthCtx = createContext<AuthState>({ session: null, loading: true });

export default function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }),
  );
  const [auth, setAuth] = useState<AuthState>({ session: null, loading: true });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setAuth({ session: data.session, loading: false }));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      setAuth({ session, loading: false });
      if (!session) client.clear();
    });
    return () => data.subscription.unsubscribe();
  }, [client]);

  return (
    <QueryClientProvider client={client}>
      <AuthCtx.Provider value={auth}>{children}</AuthCtx.Provider>
    </QueryClientProvider>
  );
}

export function useAuth() {
  return useContext(AuthCtx);
}

export function useMe() {
  const { session } = useAuth();
  const uid = session?.user.id;
  return useQuery({
    queryKey: ["me", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id,name,role")
        .eq("id", uid!)
        .maybeSingle();
      if (error) throw error;
      return data as Profile | null;
    },
  });
}
