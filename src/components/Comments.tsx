"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowUp } from "lucide-react";
import { useState } from "react";
import { notify } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import type { Comment, Profile } from "@/lib/types";

export default function Comments({
  mid, type, targetId, comments, me, names, placeholder, canNotify,
}: {
  mid: string; type: "meal" | "workout"; targetId: string; comments: Comment[]; me: Profile;
  names: Record<string, string>; placeholder: string; canNotify: boolean;
}) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    const { error } = await supabase.from("comments").insert({ membership_id: mid, target_type: type, target_id: targetId, author_id: me.id, body });
    setBusy(false);
    if (!error) {
      setText("");
      if (canNotify) notify(mid, `${type === "meal" ? "식단" : "운동 기록"}에 코멘트: ${body}`, type === "meal" ? "meals" : "workout");
    }
    qc.invalidateQueries({ queryKey: ["comments", mid] });
  };

  return (
    <div className="space-y-2.5">
      {comments.length > 0 && (
        <ul className="space-y-2 text-[14px] leading-relaxed">
          {comments.map((c) => (
            <li key={c.id}>
              <b className="mr-1.5 font-semibold">{c.author_id === me.id ? "나" : (names[c.author_id] ?? "상대")}</b>
              <span className="whitespace-pre-wrap">{c.body}</span>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="flex items-center gap-2 rounded-full bg-paper py-1 pr-1 pl-4">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} maxLength={2000}
          className="h-8 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[#a1a1aa]" />
        <button disabled={busy || !text.trim()} aria-label="등록"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-white disabled:bg-[#d4d4d8]">
          <ArrowUp className="size-4" strokeWidth={2.5} />
        </button>
      </form>
    </div>
  );
}
