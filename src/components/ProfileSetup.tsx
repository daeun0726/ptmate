"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useAuth } from "@/components/Providers";
import { supabase } from "@/lib/supabase";
import type { Role } from "@/lib/types";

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
    const { error } = await supabase
      .from("profiles")
      .insert({ id: session!.user.id, name: name.trim(), role });
    setBusy(false);
    if (error) setErr("저장하지 못했어요. 다시 시도해 주세요.");
    else qc.invalidateQueries({ queryKey: ["me"] });
  };

  return (
    <form onSubmit={save} className="space-y-6 pt-16">
      <div>
        <h1 className="text-2xl font-bold">처음 오셨네요</h1>
        <p className="mt-1 text-mute">상대방에게 보일 이름과 역할을 정해 주세요.</p>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">이름</span>
        <input required value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder="예: 이다은" />
      </label>
      <div>
        <span className="mb-1.5 block text-sm font-medium">역할</span>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ["member", "회원", "PT를 받아요 · 혼자 써도 돼요"],
              ["trainer", "트레이너", "PT를 진행해요"],
            ] as const
          ).map(([r, label, sub]) => (
            <button
              type="button"
              key={r}
              onClick={() => setRole(r)}
              className={`rounded-2xl border-2 p-4 text-left ${role === r ? "border-accent bg-accent-soft" : "border-line bg-white"}`}
            >
              <p className="font-bold">{label}</p>
              <p className="text-sm text-mute">{sub}</p>
            </button>
          ))}
        </div>
      </div>
      <button disabled={busy || !name.trim()} className="btn-pri w-full">
        시작하기
      </button>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </form>
  );
}
