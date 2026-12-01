"use client";

import { Dumbbell } from "lucide-react";
import { useState } from "react";
import { Button, ErrorText, Field, inputCls } from "@/components/ui";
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
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) setErr("코드가 맞지 않거나 만료됐어요.");
  };

  return (
    <form onSubmit={step === "email" ? send : verify} className="flex min-h-dvh flex-col pt-[calc(env(safe-area-inset-top)+64px)]">
      <div className="flex-1">
        {step === "email" ? (
          <>
            <div className="mb-6 flex size-12 items-center justify-center rounded-xl bg-ink text-white">
              <Dumbbell className="size-6" />
            </div>
            <h1 className="text-[26px] leading-snug font-bold">
              트레이너와 일정, 운동,
              <br />
              식단을 한곳에서
            </h1>
            <p className="mt-2 text-[15px] text-mute">이메일로 바로 시작할 수 있어요.</p>
            <div className="mt-10">
              <Field label="이메일">
                <input
                  type="email"
                  required
                  autoFocus
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputCls}
                  placeholder="you@example.com"
                />
              </Field>
            </div>
          </>
        ) : (
          <>
            <h1 className="text-[26px] leading-snug font-bold">메일을 확인해 주세요</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-mute">
              <b className="font-semibold text-ink">{email}</b>로 로그인 메일을 보냈어요. 메일의 링크를 누르거나, 메일에 있는 6자리
              코드를 입력하세요.
            </p>
            <div className="mt-10">
              <Field label="인증 코드" hint="메일이 안 보이면 스팸함도 확인해 주세요.">
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
                  className={`${inputCls} tabular text-center text-xl tracking-[0.4em]`}
                />
              </Field>
              <button type="button" onClick={() => setStep("email")} className="mt-4 text-sm text-mute underline underline-offset-2">
                이메일 다시 입력
              </button>
            </div>
          </>
        )}
        <ErrorText>{err}</ErrorText>
      </div>
      <div className="sticky bottom-0 bg-white pt-3 pb-[max(env(safe-area-inset-bottom),20px)]">
        {step === "email" ? (
          <Button block disabled={busy || !email.includes("@")}>
            {busy ? "보내는 중…" : "로그인 메일 받기"}
          </Button>
        ) : (
          <Button block disabled={busy || code.length < 6}>
            {busy ? "확인 중…" : "로그인"}
          </Button>
        )}
      </div>
    </form>
  );
}
