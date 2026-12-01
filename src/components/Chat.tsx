"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { fmtDate, fmtTime } from "@/lib/format";
import { notify, useMessages } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import type { Message, Profile } from "@/lib/types";

export default function Chat({ mid, me, names }: { mid: string; me: Profile; names: Record<string, string> }) {
  const qc = useQueryClient();
  const { data = [], isPending } = useMessages(mid);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [data.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    // 낙관적 업데이트: 바로 화면에 보이게
    const temp: Message = {
      id: `tmp-${Date.now()}`,
      membership_id: mid,
      sender_id: me.id,
      body,
      kind: "text",
      created_at: new Date().toISOString(),
    };
    qc.setQueryData<Message[]>(["messages", mid], (prev = []) => [...prev, temp]);
    setText("");
    const { error } = await supabase.from("messages").insert({ membership_id: mid, sender_id: me.id, body });
    setSending(false);
    if (error) setText(body);
    else notify(mid, body, "chat");
    qc.invalidateQueries({ queryKey: ["messages", mid] });
  };

  return (
    <div className="pt-3">
      {!isPending && data.length === 0 && (
        <p className="py-16 text-center text-sm text-mute">
          아직 대화가 없어요. 일정을 제안하거나 확정하면 여기에도 알림이 남아요.
        </p>
      )}
      <ul className="space-y-2 pb-24">
        {data.map((m, i) => {
          const day = fmtDate(m.created_at);
          const showDay = i === 0 || day !== fmtDate(data[i - 1].created_at);
          const mine = m.sender_id === me.id;
          return (
            <li key={m.id}>
              {showDay && <p className="my-4 text-center text-xs text-mute">{day}</p>}
              {m.kind === "system" ? (
                <p className="mx-auto w-fit max-w-[90%] rounded-md bg-paper px-2.5 py-1 text-center text-xs text-mute">
                  {names[m.sender_id] ?? ""} · {m.body}
                </p>
              ) : (
                <div className={`flex items-end gap-1.5 ${mine ? "flex-row-reverse" : ""}`}>
                  <div
                    className={`max-w-[78%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 ${
                      mine ? "rounded-br-sm bg-ink text-white" : "rounded-bl-sm bg-paper"
                    } ${m.id.startsWith("tmp-") ? "opacity-60" : ""}`}
                  >
                    {m.body}
                  </div>
                  <span className="tabular shrink-0 text-[11px] text-mute">{fmtTime(m.created_at)}</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div ref={bottom} />
      <form
        onSubmit={send}
        className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 border-t border-line bg-white/95 backdrop-blur"
      >
        <div className="mx-auto flex max-w-md items-end gap-2 px-4 py-2">
          <textarea
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="메시지"
            className="input max-h-32 resize-none py-2.5"
          />
          <button disabled={sending || !text.trim()} className="btn-pri h-11 min-h-0 shrink-0 px-4">
            전송
          </button>
        </div>
      </form>
    </div>
  );
}
