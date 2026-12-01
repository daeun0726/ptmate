import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const configured = Boolean(url && key);

// 환경변수가 없을 때도 빌드가 깨지지 않도록 자리표시 값으로 만들고, 화면에서 안내한다.
export const supabase = createClient(url || "http://localhost", key || "missing", {
  // implicit: 메일 링크를 다른 브라우저(예: 메일 앱 내장 브라우저)에서 열어도 로그인되게
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit" },
});
