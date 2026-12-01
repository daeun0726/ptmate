"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function Login() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true, emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (error) setErr(error.message.includes("rate") ? "잠시 후 다시 시도해 주세요." : error.message);
    else setStep("code");
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: "email",
    });
    setBusy(false);
    if (error) setErr("코드가 맞지 않거나 만료됐어요.");
  };

  return (
    <div className="pt-16">
      <h1 className="text-3xl font-bold">PT메이트</h1>
      <p className="mt-2 text-mute">트레이너와 일정, 대화, 식단을 한곳에서.</p>

      {step === "email" ? (
        <form onSubmit={send} className="mt-10 space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">이메일</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
              placeholder="you@example.com"
            />
          </label>
          <button disabled={busy} className="btn-pri w-full">
            {busy ? "보내는 중…" : "로그인 코드 받기"}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-10 space-y-3">
          <p className="text-sm leading-relaxed">
            <b>{email}</b>로 로그인 메일을 보냈어요. 메일의 <b>링크를 누르면</b> 바로 로그인돼요.
            메일에 6자리 코드가 있다면 아래에 입력해도 돼요.
          </p>
          <p className="text-xs text-mute">메일이 안 보이면 스팸함도 확인해 주세요.</p>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
            className="input tabular text-center text-2xl tracking-[0.4em]"
          />
          <button disabled={busy || code.length < 6} className="btn-pri w-full">
            {busy ? "확인 중…" : "로그인"}
          </button>
          <button type="button" onClick={() => setStep("email")} className="w-full py-2 text-sm text-mute">
            이메일 다시 입력
          </button>
        </form>
      )}
      {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
    </div>
  );
}
