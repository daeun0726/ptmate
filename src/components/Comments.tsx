"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { notify } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import type { Comment, Profile } from "@/lib/types";

export default function Comments({
  mid,
  type,
  targetId,
  comments,
  me,
  names,
  placeholder,
  canNotify,
}: {
  mid: string;
  type: "meal" | "workout";
  targetId: string;
  comments: Comment[];
  me: Profile;
  names: Record<string, string>;
  placeholder: string;
  canNotify: boolean;
}) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    const { error } = await supabase
      .from("comments")
      .insert({ membership_id: mid, target_type: type, target_id: targetId, author_id: me.id, body });
    setBusy(false);
    if (!error) {
      setText("");
      if (canNotify) notify(mid, `${type === "meal" ? "식단" : "운동 기록"}에 코멘트: ${body}`, type === "meal" ? "meals" : "workout");
    }
    qc.invalidateQueries({ queryKey: ["comments", mid] });
  };

  return (
    <div className="space-y-2">
      {comments.length > 0 && (
        <ul className="space-y-1.5 border-t border-line pt-3 text-sm">
          {comments.map((c) => (
            <li key={c.id}>
              <b className="mr-1.5">{c.author_id === me.id ? "나" : (names[c.author_id] ?? "상대")}</b>
              <span className="whitespace-pre-wrap">{c.body}</span>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          maxLength={2000}
          className="input h-10 py-0 text-sm"
        />
        <button disabled={busy || !text.trim()} className="shrink-0 px-2 text-sm font-semibold text-accent disabled:opacity-40">
          등록
        </button>
      </form>
    </div>
  );
}
