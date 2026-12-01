"use client";

import { Dumbbell } from "lucide-react";
import { useState } from "react";
import { Button, ErrorText, Field, inputCls, Segmented } from "@/components/ui";
import { supabase } from "@/lib/supabase";

/**
 * 이메일 + 비밀번호 로그인.
 * 로그인할 때마다 메일을 보내는 방식은 Supabase 기본 메일 발송 한도(시간당 몇 통)에 금방 걸려서,
 * 메일은 가입할 때 확인용으로 한 번만 보낸다.
 */
function korean(msg: string) {
  if (/rate limit|too many/i.test(msg)) return "메일을 너무 자주 보냈어요. 잠시 후 다시 시도해 주세요.";
  if (/invalid login credentials/i.test(msg)) return "이메일이나 비밀번호가 맞지 않아요.";
  if (/not confirmed/i.test(msg)) return "가입 확인 메일의 링크를 먼저 눌러 주세요. 메일이 안 보이면 스팸함도 확인해 주세요.";
  if (/already registered|already exists/i.test(msg)) return "이미 가입된 이메일이에요. 로그인해 주세요.";
  if (/password/i.test(msg)) return "비밀번호는 6자 이상으로 해 주세요.";
  return "처리하지 못했어요. 다시 시도해 주세요.";
}

export default function Login() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
      if (error) setErr(korean(error.message));
    } else {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: pw,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) setErr(korean(error.message));
      else if (!data.session) setSent(true); // 확인 메일 발송됨
    }
    setBusy(false);
  };

  if (sent)
    return (
      <div className="flex min-h-dvh flex-col pt-[calc(env(safe-area-inset-top)+64px)]">
        <div className="flex-1">
          <h1 className="text-[26px] leading-snug font-bold">메일을 확인해 주세요</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-mute">
            <b className="font-semibold text-ink">{email}</b>로 가입 확인 메일을 보냈어요. 메일의 링크를 누르면 가입이 끝나요. 메일이 안
            보이면 스팸함도 확인해 주세요.
          </p>
          <p className="mt-4 text-[13px] text-mute">확인은 처음 한 번만 하면 되고, 다음부터는 비밀번호로 바로 로그인해요.</p>
        </div>
        <div className="pb-[max(env(safe-area-inset-bottom),20px)]">
          <Button block variant="secondary" onClick={() => { setSent(false); setMode("login"); }}>
            로그인 화면으로
          </Button>
        </div>
      </div>
    );

  return (
    <form onSubmit={submit} className="flex min-h-dvh flex-col pt-[calc(env(safe-area-inset-top)+64px)]">
      <div className="flex-1">
        <div className="mb-6 flex size-12 items-center justify-center rounded-xl bg-ink text-white">
          <Dumbbell className="size-6" />
        </div>
        <h1 className="text-[26px] leading-snug font-bold">
          트레이너와 일정, 운동,
          <br />
          식단을 한곳에서
        </h1>
        <div className="mt-8">
          <Segmented
            options={[
              ["login", "로그인"],
              ["signup", "회원가입"],
            ]}
            value={mode}
            onChange={(m) => { setMode(m); setErr(""); }}
          />
        </div>
        <div className="mt-6 space-y-4">
          <Field label="이메일">
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="you@example.com" />
          </Field>
          <Field label="비밀번호" hint={mode === "signup" ? "6자 이상" : undefined}>
            <input
              type="password"
              required
              minLength={6}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              className={inputCls}
            />
          </Field>
        </div>
        <ErrorText>{err}</ErrorText>
      </div>
      <div className="sticky bottom-0 bg-white pt-3 pb-[max(env(safe-area-inset-bottom),20px)]">
        <Button block disabled={busy || !email.includes("@") || pw.length < 6}>
          {busy ? "잠시만요…" : mode === "login" ? "로그인" : "가입하기"}
        </Button>
      </div>
    </form>
  );
}
