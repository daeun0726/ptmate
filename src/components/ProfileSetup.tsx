"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/components/Providers";
import { Button, ErrorText, Field, inputCls } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import type { Role } from "@/lib/types";

const ROLES: [Role, string, string][] = [
  ["member", "회원", "PT를 받아요. 트레이너 없이 혼자 써도 돼요."],
  ["trainer", "트레이너", "회원의 일정, 운동, 식단을 관리해요."],
];

export default function ProfileSetup() {
  const { session } = useAuth();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("profiles").insert({ id: session!.user.id, name: name.trim(), role });
    setBusy(false);
    if (error) setErr("저장하지 못했어요. 다시 시도해 주세요.");
    else qc.invalidateQueries({ queryKey: ["me"] });
  };

  return (
    <form onSubmit={save} className="flex min-h-dvh flex-col pt-[calc(env(safe-area-inset-top)+64px)]">
      <div className="flex-1 space-y-8">
        <div>
          <h1 className="text-[26px] leading-snug font-bold">반가워요!</h1>
          <p className="mt-2 text-[15px] text-mute">상대에게 보일 이름과 역할을 정해 주세요.</p>
        </div>
        <Field label="이름">
          <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={30} className={inputCls} placeholder="예: 이다은" />
        </Field>
        <div>
          <span className="mb-2 block text-[13px] font-medium text-mute">역할</span>
          <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {ROLES.map(([r, label, sub]) => (
              <button
                type="button"
                key={r}
                onClick={() => setRole(r)}
                aria-pressed={role === r}
                className="flex w-full items-center gap-3 px-4 py-4 text-left active:bg-paper"
              >
                <div className="flex-1">
                  <p className="text-[15px] font-semibold">{label}</p>
                  <p className="mt-0.5 text-[13px] text-mute">{sub}</p>
                </div>
                <span
                  className={`flex size-6 items-center justify-center rounded-full border ${role === r ? "border-ink bg-ink text-white" : "border-line"}`}
                >
                  {role === r && <Check className="size-4" strokeWidth={3} />}
                </span>
              </button>
            ))}
          </div>
        </div>
        <ErrorText>{err}</ErrorText>
      </div>
      <div className="sticky bottom-0 bg-white pt-3 pb-[max(env(safe-area-inset-bottom),20px)]">
        <Button block disabled={busy || !name.trim()}>
          시작하기
        </Button>
      </div>
    </form>
  );
}
